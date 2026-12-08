"""User preferences, stored in ``data/settings.json`` (never in the registry)."""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path

from universal_converter.presets import ConversionSettings

log = logging.getLogger(__name__)


@dataclass
class AppSettings:
    output_dir: str = ""
    same_as_source: bool = True
    include_subfolders: bool = False
    last_format: str = ""
    conversion: ConversionSettings = field(default_factory=ConversionSettings)
    last_input_dir: str = ""
    check_updates: bool = True
    """Check for app and engine updates when the app starts."""

    def to_dict(self) -> dict:
        return {
            "output_dir": self.output_dir,
            "same_as_source": self.same_as_source,
            "include_subfolders": self.include_subfolders,
            "last_format": self.last_format,
            "last_input_dir": self.last_input_dir,
            "check_updates": self.check_updates,
            "conversion": self.conversion.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict) -> AppSettings:
        return cls(
            output_dir=str(data.get("output_dir", "")),
            same_as_source=bool(data.get("same_as_source", True)),
            include_subfolders=bool(data.get("include_subfolders", False)),
            last_format=str(data.get("last_format", "")),
            last_input_dir=str(data.get("last_input_dir", "")),
            check_updates=bool(data.get("check_updates", True)),
            conversion=ConversionSettings.from_dict(data.get("conversion") or {}),
        )

    @classmethod
    def load(cls, path: Path) -> AppSettings:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return cls()
        except (OSError, json.JSONDecodeError) as exc:
            log.warning("ignoring unreadable settings %s: %s", path, exc)
            return cls()
        return cls.from_dict(data if isinstance(data, dict) else {})

    def save(self, path: Path) -> None:
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.to_dict(), indent=2) + "\n", encoding="utf-8")
            tmp.replace(path)
        except OSError as exc:
            log.warning("cannot save settings %s: %s", path, exc)
