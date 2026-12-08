"""pdf2docx_cli: convert one PDF to DOCX with pdf2docx (PyMuPDF).

Built as a separate Nuitka standalone program (``engines/pdf2docx/pdf2docx_cli.exe``)
by ``tools/build_pdf2docx.py``. It is a separate program, run as a subprocess, because
PyMuPDF is AGPL: the converter talks to it only through its command line.

    pdf2docx_cli INPUT.pdf OUTPUT.docx [--password TEXT]
    pdf2docx_cli --version

Progress is printed on stdout, one line per step, for the application to parse:

    PROGRESS <done> <total>

The conversion has two passes over the pages (parse, then create), so ``total`` is
twice the page count. Errors go to stderr with a non-zero exit code:
2 bad arguments, 3 unreadable or encrypted PDF, 4 conversion failed.
"""

from __future__ import annotations

import argparse
import contextlib
import logging
import re
import sys

_PAGE_RE = re.compile(r"\((\d+)/(\d+)\) Page")


class ProgressHandler(logging.Handler):
    """Turns pdf2docx's ``(i/N) Page i`` log lines into PROGRESS lines."""

    def __init__(self) -> None:
        super().__init__(logging.INFO)
        self.passes = 0  # 1 while parsing pages, 2 while creating them
        self.last = 0

    def emit(self, record: logging.LogRecord) -> None:
        try:
            msg = record.getMessage()
        except Exception:
            return
        if "Parsing pages" in msg:
            self.passes = 1
        elif "Creating pages" in msg:
            self.passes = 2
        match = _PAGE_RE.search(msg)
        if match and self.passes:
            done, total = int(match.group(1)), int(match.group(2))
            step = (self.passes - 1) * total + done
            if step > self.last:
                self.last = step
                print(f"PROGRESS {step} {2 * total}", flush=True)
        elif record.levelno >= logging.WARNING:
            print(msg, file=sys.stderr, flush=True)


def versions() -> str:
    from importlib import metadata

    parts = []
    for dist in ("pdf2docx", "PyMuPDF"):
        try:
            parts.append(f"{dist} {metadata.version(dist)}")
        except metadata.PackageNotFoundError:
            import pdf2docx  # noqa: F401 - Nuitka builds may lack dist-info

            parts.append(f"{dist} (bundled)")
    return ", ".join(parts)


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        with contextlib.suppress(AttributeError, ValueError):
            stream.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(prog="pdf2docx_cli", description="Convert a PDF to DOCX.")
    parser.add_argument("input", nargs="?")
    parser.add_argument("output", nargs="?")
    parser.add_argument("--password", default=None)
    parser.add_argument("--version", action="store_true")
    args = parser.parse_args(argv)
    if args.version:
        print(versions())
        return 0
    if not args.input or not args.output:
        parser.print_usage(sys.stderr)
        return 2

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(ProgressHandler())
    root.setLevel(logging.INFO)

    import pymupdf

    from pdf2docx import Converter

    try:
        doc = pymupdf.open(args.input)
    except Exception as exc:
        print(f"Cannot open the PDF: {exc}", file=sys.stderr)
        return 3
    try:
        if doc.needs_pass and not (args.password and doc.authenticate(args.password)):
            print("The PDF is password-protected.", file=sys.stderr)
            return 3
        if doc.page_count == 0:
            print("The PDF has no pages.", file=sys.stderr)
            return 3
    finally:
        doc.close()

    try:
        cv = Converter(args.input, password=args.password)
        try:
            # multi_processing stays off: it spawns copies of this exe.
            cv.convert(args.output, multi_processing=False)
        finally:
            cv.close()
    except Exception as exc:
        print(f"Conversion failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 4
    return 0


if __name__ == "__main__":
    sys.exit(main())
