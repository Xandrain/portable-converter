"""Small dialogs: installed engines, About text."""

from __future__ import annotations

import html

from PySide6.QtWidgets import (
    QDialog,
    QDialogButtonBox,
    QHeaderView,
    QLabel,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from universal_converter import APP_NAME, __version__
from universal_converter.core import ConverterCore


def engine_rows(core: ConverterCore) -> list[tuple[str, str, str, str]]:
    """(engine, installed version, status, licence) for each engine package."""
    rows = []
    for pkg in core.registry.packages.values():
        if pkg.installed:
            status = "Installed"
            if pkg.outdated:
                status = f"Installed (expected {pkg.manifest_version})"
        else:
            status = "Not installed"
        rows.append((pkg.label, pkg.installed_version or "-", status, pkg.license))
    return rows


class EnginesDialog(QDialog):
    def __init__(self, core: ConverterCore, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.setWindowTitle("Engines")
        self.resize(640, 320)
        layout = QVBoxLayout(self)
        rows = engine_rows(core)
        table = QTableWidget(len(rows), 4, self)
        table.setHorizontalHeaderLabels(["Engine", "Version", "Status", "License"])
        table.verticalHeader().setVisible(False)
        table.setEditTriggers(QTableWidget.NoEditTriggers)
        for r, values in enumerate(rows):
            for c, value in enumerate(values):
                table.setItem(r, c, QTableWidgetItem(value))
        table.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeToContents)
        table.horizontalHeader().setStretchLastSection(True)
        layout.addWidget(table)
        note = QLabel(
            f"Engines live in: {core.paths.engines}\n"
            "Missing engines are installed with tools/fetch_engines.py "
            "(an in-app updater is planned)."
        )
        note.setWordWrap(True)
        layout.addWidget(note)
        buttons = QDialogButtonBox(QDialogButtonBox.Close)
        buttons.rejected.connect(self.reject)
        buttons.accepted.connect(self.accept)
        layout.addWidget(buttons)


def about_text(core: ConverterCore) -> str:
    engines = "".join(
        f"<li>{html.escape(label)} {html.escape(version)} ({html.escape(lic)})</li>"
        for label, version, _status, lic in engine_rows(core)
    )
    return (
        f"<h3>{APP_NAME} {__version__}</h3>"
        "<p>A portable file converter for documents, images, video and audio.</p>"
        "<p>This software uses FFmpeg, LibreOffice, Pandoc, ImageMagick, resvg and "
        "Poppler, run as separate programs:</p>"
        f"<ul>{engines}</ul>"
        "<p>Released under the GNU General Public License v3.0 or later. "
        "Each engine keeps its own licence: see Help &gt; Licenses.</p>"
    )
