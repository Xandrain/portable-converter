#!/usr/bin/env python3
"""Engine packs and the update channel (used by the CI, see .github/workflows/).

The app's updater reads ``updates.json`` from the ``updates`` GitHub release. This
tool maintains it:

``check [--apply]``
    Looks for newer upstream versions of the engines that have an ``upstream`` entry
    in ``engines.json`` (GitHub releases or a download listing). With ``--apply`` it
    rewrites their version and URLs and clears their ``sha256`` (pin them again with
    ``fetch_engines.py --pin NAME``). Prints the bumped names, one per line.

``pending --channel updates.json``
    Engines whose ``engines.json`` version is not the one published in the channel
    (new bumps, or engines never published). Prints names, one per line.

``pack NAME... --out DIR``
    Zips the installed ``engines/NAME`` and ``licenses/NAME`` into
    ``DIR/engine-NAME-VERSION.zip`` (``engine/...`` + ``licenses/...``).

``manifest --channel IN --out OUT [--packs DIR] [--app-zip ZIP --app-version V]``
    Writes the new ``updates.json``: the previous channel, plus the packs found in
    ``DIR`` and/or the app pack.

Upstream entries (``engines.json``)::

    "upstream": {"github": "owner/repo", "pattern": "^v(\\d+\\.\\d+\\.\\d+)$"}
    "upstream": {"github": "owner/repo", "match": "name", "pattern": "(\\d+\\.\\d+\\.\\d+)"}
    "upstream": {"listing": "https://host/dir/", "pattern": "href=\\"(26\\.2\\.\\d+)/\\""}

``pattern``'s first group is the version, read from the release ``tag`` (default)
or ``name``. Drafts and pre-releases are ignored. When an engine is bumped, its
old version (and old release tag) is replaced by the new one in ``url``,
``source_url`` and ``license_urls``.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MANIFEST = REPO / "engines.json"
CHANNEL_BASE = "https://github.com/Xandrain/portable-converter/releases/download/updates/"
USER_AGENT = "universal-converter-engine-packs"
STAMP = ".engine.json"


def version_key(version: str) -> tuple[int, ...]:
    return tuple(int(n) for n in re.findall(r"\d+", version))


def http_get(url: str) -> bytes:
    headers = {"User-Agent": USER_AGENT}
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = f"Bearer {token}"
        headers["Accept"] = "application/vnd.github+json"
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
        return r.read()


# --------------------------------------------------------------------------- check


def github_candidates(spec: dict, fetch=http_get) -> list[tuple[str, str]]:
    """(version, tag) of the published releases matching the spec."""
    data = json.loads(fetch(f"https://api.github.com/repos/{spec['github']}/releases?per_page=50"))
    pattern = re.compile(spec["pattern"])
    field = spec.get("match", "tag")
    found = []
    for rel in data:
        if rel.get("draft") or rel.get("prerelease"):
            continue
        text = rel.get("tag_name" if field == "tag" else "name") or ""
        m = pattern.search(text)
        if m:
            found.append((m.group(1), rel.get("tag_name") or ""))
    return found


def listing_candidates(spec: dict, fetch=http_get) -> list[tuple[str, str]]:
    text = fetch(spec["listing"]).decode("utf-8", "replace")
    return [(v, v) for v in re.findall(spec["pattern"], text)]


def latest(spec: dict, fetch=http_get) -> tuple[str, str] | None:
    if "github" in spec:
        found = github_candidates(spec, fetch)
    elif "listing" in spec:
        found = listing_candidates(spec, fetch)
    else:
        raise ValueError(f"unknown upstream spec {spec}")
    return max(found, key=lambda vt: version_key(vt[0])) if found else None


def _replace(text: str, old: str, new: str) -> str:
    if not old or old == new:
        return text
    return re.sub(rf"(?<![\d.]){re.escape(old)}(?!\d|\.\d)", new, text)


def bump_entry(entry: dict, new_version: str, *, old_tag: str = "", new_tag: str = "") -> dict:
    """Return a copy of an engines.json entry moved to ``new_version``."""
    old = entry["version"]
    out = dict(entry)

    def sub(text: str) -> str:
        if old_tag and new_tag:
            text = _replace(text, old_tag, new_tag)
        text = _replace(text, old, new_version)
        # "26.09.0-0" -> also "26.09.0" (upstream version inside licence URLs).
        if "-" in old and "-" in new_version:
            text = _replace(text, old.split("-")[0], new_version.split("-")[0])
        return text

    out["version"] = new_version
    out["url"] = sub(entry["url"])
    if entry.get("source_url"):
        out["source_url"] = sub(entry["source_url"])
    if entry.get("license_urls"):
        out["license_urls"] = [sub(u) for u in entry["license_urls"]]
    out["sha256"] = ""
    return out


def check(manifest: Path, *, apply: bool, fetch=http_get, log=print) -> list[str]:
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    bumped = []
    for i, entry in enumerate(raw["engines"]):
        spec = entry.get("upstream")
        if not spec:
            continue
        try:
            if "github" in spec:
                found = github_candidates(spec, fetch)
                best = max(found, key=lambda vt: version_key(vt[0])) if found else None
                old_tag = next((t for v, t in found if v == entry["version"]), "")
            else:
                best, old_tag = latest(spec, fetch), ""
        except (OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
            log(f"{entry['name']}: cannot check upstream: {exc}", file=sys.stderr)
            continue
        if best is None:
            log(f"{entry['name']}: no upstream release matches", file=sys.stderr)
            continue
        version, tag = best
        if version_key(version) <= version_key(entry["version"]):
            log(f"{entry['name']}: {entry['version']} is the latest", file=sys.stderr)
            continue
        log(f"{entry['name']}: {entry['version']} -> {version}", file=sys.stderr)
        bumped.append(entry["name"])
        if apply:
            raw["engines"][i] = bump_entry(entry, version, old_tag=old_tag, new_tag=tag)
    if apply and bumped:
        manifest.write_text(json.dumps(raw, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return bumped


# --------------------------------------------------------------------------- channel


def load_channel(path: Path | None) -> dict:
    if path and path.is_file():
        data = json.loads(path.read_text(encoding="utf-8"))
        if data.get("schema") == 1:
            data.setdefault("engines", {})
            return data
    return {"schema": 1, "app": None, "engines": {}}


def pending(manifest: Path, channel: dict) -> list[str]:
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    published = channel.get("engines", {})
    return [
        e["name"]
        for e in raw["engines"]
        if published.get(e["name"], {}).get("version") != e["version"]
    ]


def asset_name(name: str, version: str) -> str:
    return f"engine-{name}-{re.sub(r'[^A-Za-z0-9._-]', '_', version)}.zip"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def pack(name: str, root: Path, out: Path) -> Path:
    engine = root / "engines" / name
    stamp = json.loads((engine / STAMP).read_text(encoding="utf-8"))
    target = out / asset_name(name, str(stamp["version"]))
    out.mkdir(parents=True, exist_ok=True)
    target.unlink(missing_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for prefix, folder in (("engine", engine), ("licenses", root / "licenses" / name)):
            if not folder.is_dir():
                continue
            for path in sorted(p for p in folder.rglob("*") if p.is_file()):
                zf.write(path, f"{prefix}/{path.relative_to(folder).as_posix()}")
    print(f"{target.name} ({target.stat().st_size >> 20} MiB)", file=sys.stderr)
    return target


def build_channel(
    channel: dict,
    manifest: Path,
    *,
    packs: Path | None = None,
    base_url: str = CHANNEL_BASE,
    app_zip: Path | None = None,
    app_version: str = "",
    app_url: str = "",
    app_page: str = "",
) -> dict:
    out = {"schema": 1, "app": channel.get("app"), "engines": dict(channel.get("engines", {}))}
    entries = {e["name"]: e for e in json.loads(manifest.read_text(encoding="utf-8"))["engines"]}
    for zip_path in sorted(packs.glob("engine-*.zip")) if packs else []:
        with zipfile.ZipFile(zip_path) as zf:
            stamp = json.loads(zf.read(f"engine/{STAMP}"))
        name = next((n for n in entries if zip_path.name.startswith(f"engine-{n}-")), None)
        if name is None or asset_name(name, str(stamp["version"])) != zip_path.name:
            raise SystemExit(f"cannot tell which engine {zip_path.name} is")
        item = {
            "version": str(stamp["version"]),
            "url": base_url + zip_path.name,
            "sha256": sha256_file(zip_path),
            "size": zip_path.stat().st_size,
        }
        if entries[name].get("min_app"):
            item["min_app"] = entries[name]["min_app"]
        out["engines"][name] = item
    if app_zip:
        out["app"] = {
            "version": app_version,
            "url": app_url,
            "sha256": sha256_file(app_zip),
            "size": app_zip.stat().st_size,
            "page": app_page,
        }
    return out


# --------------------------------------------------------------------------- CLI


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--manifest", type=Path, default=MANIFEST)
    sub = parser.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("check")
    p.add_argument("--apply", action="store_true")
    p = sub.add_parser("pending")
    p.add_argument("--channel", type=Path)
    p = sub.add_parser("pack")
    p.add_argument("names", nargs="+")
    p.add_argument("--root", type=Path, default=REPO)
    p.add_argument("--out", type=Path, required=True)
    p = sub.add_parser("manifest")
    p.add_argument("--channel", type=Path)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--packs", type=Path)
    p.add_argument("--base-url", default=CHANNEL_BASE)
    p.add_argument("--app-zip", type=Path)
    p.add_argument("--app-version", default="")
    p.add_argument("--app-url", default="")
    p.add_argument("--app-page", default="")
    args = parser.parse_args(argv)

    if args.cmd == "check":
        for name in check(args.manifest, apply=args.apply):
            print(name)
    elif args.cmd == "pending":
        for name in pending(args.manifest, load_channel(args.channel)):
            print(name)
    elif args.cmd == "pack":
        for name in args.names:
            pack(name, args.root, args.out)
    elif args.cmd == "manifest":
        if args.app_zip and not (args.app_version and args.app_url):
            parser.error("--app-zip needs --app-version and --app-url")
        data = build_channel(
            load_channel(args.channel),
            args.manifest,
            packs=args.packs,
            base_url=args.base_url,
            app_zip=args.app_zip,
            app_version=args.app_version,
            app_url=args.app_url,
            app_page=args.app_page,
        )
        args.out.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
