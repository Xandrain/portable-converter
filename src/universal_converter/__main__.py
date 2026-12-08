"""Entry point: ``python -m universal_converter``."""

from __future__ import annotations

import sys

from universal_converter import APP_NAME, __version__
from universal_converter.paths import get_paths, non_ascii_chars


def main() -> int:
    from PySide6.QtWidgets import QApplication, QLabel, QMessageBox

    paths = get_paths()
    app = QApplication(sys.argv)
    app.setApplicationName(APP_NAME)
    app.setApplicationVersion(__version__)

    if not paths.is_writable():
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

    # Placeholder window: the real UI is built in Phase 1.
    window = QLabel(f"{APP_NAME} {__version__}\n\nApp folder: {paths.root}")
    window.setMargin(24)
    window.setWindowTitle(APP_NAME)
    window.show()
    return app.exec()


if __name__ == "__main__":
    sys.exit(main())
