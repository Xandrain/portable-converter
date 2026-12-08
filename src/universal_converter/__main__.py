"""Entry point: ``python -m universal_converter`` or ``UniversalConverter.exe``.

Options:
  --self-test   convert generated samples with every engine, write
                data/logs/self-test.log and exit (0 = all passed)
  --keep        with --self-test, keep the generated files in data/temp
  --version     write the version to data/logs/version.txt and exit (used to check
                that an updated app starts)
"""

from __future__ import annotations

import argparse
import contextlib
import logging
import logging.handlers
import shutil
import sys

from universal_converter import APP_NAME, __version__
from universal_converter.paths import AppPaths, get_paths, non_ascii_chars

log = logging.getLogger("universal_converter")


def setup_logging(paths: AppPaths) -> None:
    handler = logging.handlers.RotatingFileHandler(
        paths.logs / "converter.log", maxBytes=2 << 20, backupCount=2, encoding="utf-8"
    )
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)


def clean_temp(paths: AppPaths) -> None:
    """Empty data/temp left over from a previous run (kept self-test folders included)."""
    if not paths.temp.is_dir():
        return
    for child in paths.temp.iterdir():
        if child.is_dir():
            shutil.rmtree(child, ignore_errors=True)
        else:
            with contextlib.suppress(OSError):
                child.unlink()


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="UniversalConverter", add_help=True)
    parser.add_argument("--self-test", action="store_true", help="run the built-in self-test")
    parser.add_argument("--keep", action="store_true", help="keep self-test files")
    parser.add_argument("--version", action="store_true", help="write the version and exit")
    args, _qt_args = parser.parse_known_args(argv)
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    paths = get_paths()
    writable = paths.is_writable()
    if writable:
        setup_logging(paths)
        clean_temp(paths)
        log.info("%s %s starting from %s", APP_NAME, __version__, paths.root)

    update_message = None
    if writable:
        from universal_converter import updates

        updates.cleanup_leftovers(paths)
        if args.self_test or args.version:
            # A script started the updated app: it runs, so keep the update.
            update_message = updates.confirm_app_update(paths)
            if update_message:
                log.info("%s", update_message)

    if args.version:
        if writable:
            (paths.logs / "version.txt").write_text(__version__ + "\n", encoding="utf-8")
        print(__version__)
        return 0

    from universal_converter.core import ConverterCore

    if args.self_test:
        if not writable:
            return 2
        from universal_converter.selftest import run_self_test

        return run_self_test(ConverterCore(paths), keep=args.keep)

    from PySide6.QtWidgets import QApplication, QMessageBox

    app = QApplication(sys.argv)
    app.setApplicationName(APP_NAME)
    app.setApplicationVersion(__version__)

    if not writable:
        QMessageBox.critical(
            None,
            APP_NAME,
            f"Cannot write to the data folder:\n{paths.data}\n\n"
            "Copy the application to a writable folder or USB stick.",
        )
        return 1

    bad = non_ascii_chars(paths.root)
    if bad:
        QMessageBox.warning(
            None,
            APP_NAME,
            "The application folder contains non-ASCII characters "
            f"({' '.join(bad)}):\n{paths.root}\n\n"
            "Document conversions (LibreOffice) may fail. Move the application "
            "to a path that only uses plain ASCII characters, e.g. C:\\Tools\\Converter.",
        )

    from universal_converter.ui.main_window import MainWindow

    window = MainWindow(ConverterCore(paths))
    window.show()
    # The window is up: an update the launcher just applied works, keep it.
    update_message = updates.confirm_app_update(paths)
    window.start_update_check(update_message)
    code = app.exec()
    if window.restart_requested:
        return updates.RESTART_EXIT_CODE
    return code


if __name__ == "__main__":
    sys.exit(main())
