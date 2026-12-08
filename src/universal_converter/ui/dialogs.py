"""Small dialogs: installed engines, licences, About text."""

from __future__ import annotations

import html
from pathlib import Path

from PySide6.QtCore import Qt, QUrl, Signal
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import (
    QDialog,
    QDialogButtonBox,
    QHeaderView,
    QLabel,
    QListWidget,
    QPushButton,
    QSplitter,
    QTableWidget,
    QTableWidgetItem,
    QTextBrowser,
    QVBoxLayout,
    QWidget,
)

from universal_converter import APP_NAME, __version__
from universal_converter.core import ConverterCore
from universal_converter.notices import APP_SOURCE, Component, components

MAX_INLINE_TEXT = 512 * 1024
TEXT_SUFFIXES = {"", ".txt", ".md"}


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
    install_requested = Signal()
    """The user asked to install missing engines or update the installed ones."""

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
            "Install or Update Engines downloads the versions tested for this app, "
            "checks them and keeps the previous version if anything goes wrong."
        )
        note.setWordWrap(True)
        layout.addWidget(note)
        buttons = QDialogButtonBox(QDialogButtonBox.Close)
        install = QPushButton("Install or Update Engines…")
        install.clicked.connect(self._install)
        buttons.addButton(install, QDialogButtonBox.ActionRole)
        buttons.rejected.connect(self.reject)
        buttons.accepted.connect(self.accept)
        layout.addWidget(buttons)

    def _install(self) -> None:
        self.accept()
        self.install_requested.emit()


def about_text(core: ConverterCore) -> str:
    engines = "".join(
        f"<li>{html.escape(label)} {html.escape(version)} ({html.escape(lic)})</li>"
        for label, version, _status, lic in engine_rows(core)
    )
    return (
        f"<h3>{APP_NAME} {__version__}</h3>"
        "<p>A portable file converter for documents, images, video and audio.</p>"
        "<p>This software uses FFmpeg, LibreOffice, Pandoc, ImageMagick, resvg, "
        "Poppler and (optionally) Ghostscript, run as separate programs:</p>"
        f"<ul>{engines}</ul>"
        "<p>Released under the GNU General Public License v3.0 or later. "
        "Each engine keeps its own licence: see Help &gt; Licenses.</p>"
    )


def read_text_file(path: Path) -> str:
    """Contents of a licence file for display (plain text, size-limited)."""
    try:
        data = path.read_bytes()[:MAX_INLINE_TEXT]
    except OSError as exc:
        return f"(cannot read {path.name}: {exc})"
    return data.decode("utf-8", errors="replace")


def license_html(component: Component | None, folder: Path, app_license: Path) -> str:
    """HTML shown for one entry of the Licenses window (None = the application)."""
    esc = html.escape
    if component is None:
        parts = [
            f"<h3>{esc(APP_NAME)} {esc(__version__)}</h3>",
            "<p>GNU General Public License v3.0 or later.<br>"
            f"Source code: <a href='{APP_SOURCE}'>{esc(APP_SOURCE)}</a></p>",
        ]
        files = [app_license] if app_license.is_file() else []
    else:
        parts = [f"<h3>{esc(component.label)} {esc(component.version)}</h3>", "<p>"]
        parts.append(f"License: <b>{esc(component.license)}</b><br>")
        if component.role:
            parts.append(f"Used for: {esc(component.role)}<br>")
        if component.homepage:
            url = component.homepage
            parts.append(f"Website: <a href='{url}'>{esc(url)}</a><br>")
        if component.source_url:
            parts.append(
                f"Source code: <a href='{component.source_url}'>{esc(component.source_url)}</a>"
            )
        parts.append("</p>")
        files = sorted(p for p in folder.rglob("*") if p.is_file()) if folder.is_dir() else []
        if not files:
            parts.append("<p><i>No licence files found in " + esc(str(folder)) + ".</i></p>")
    if files:
        links = ", ".join(
            f"<a href='{QUrl.fromLocalFile(str(f)).toString()}'>{esc(f.name)}</a>" for f in files
        )
        parts.append(f"<p>Files: {links}</p>")
    for f in files:
        if (f.suffix.lower() in TEXT_SUFFIXES and f.name != "SOURCE.txt") or f is app_license:
            parts.append(f"<hr><p><b>{esc(f.name)}</b></p><pre>{esc(read_text_file(f))}</pre>")
    source_txt = folder / "SOURCE.txt"
    if component is not None and source_txt.is_file():
        parts.insert(1, f"<pre>{esc(read_text_file(source_txt))}</pre>")
    return "".join(parts)


class LicensesDialog(QDialog):
    """Help > Licenses: the application and every third-party component."""

    def __init__(self, core: ConverterCore, parent: QWidget | None = None) -> None:
        super().__init__(parent)
        self.core = core
        self.setWindowTitle("Licenses")
        self.resize(900, 600)
        root = core.paths.root
        self.app_license = next(
            (p for p in (root / "LICENSE.txt", root / "LICENSE") if p.is_file()), root / "LICENSE"
        )
        self.entries: list[Component | None] = [None, *components(root / "engines.json")]

        layout = QVBoxLayout(self)
        intro = QLabel(
            f"{APP_NAME} is free software (GPL-3.0-or-later). It runs the engines below as "
            "separate programs; each keeps its own licence. THIRD_PARTY_NOTICES.md in the "
            "application folder sums them up."
        )
        intro.setWordWrap(True)
        layout.addWidget(intro)

        splitter = QSplitter(Qt.Horizontal, self)
        self.list = QListWidget(splitter)
        for entry in self.entries:
            if entry is None:
                self.list.addItem(f"{APP_NAME} (this application)")
            else:
                optional = " (optional)" if entry.optional else ""
                self.list.addItem(f"{entry.label} {entry.version}{optional}")
        self.text = QTextBrowser(splitter)
        self.text.setOpenExternalLinks(True)
        splitter.setStretchFactor(1, 3)
        splitter.setSizes([260, 640])
        layout.addWidget(splitter, 1)
        self.list.currentRowChanged.connect(self.show_entry)

        buttons = QDialogButtonBox(QDialogButtonBox.Close)
        btn_folder = QPushButton("Open Licenses Folder")
        btn_folder.clicked.connect(self.open_folder)
        buttons.addButton(btn_folder, QDialogButtonBox.ActionRole)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self.list.setCurrentRow(0)

    def show_entry(self, row: int) -> None:
        if not 0 <= row < len(self.entries):
            return
        entry = self.entries[row]
        folder = self.core.paths.licenses / (entry.name if entry else "")
        self.text.setHtml(license_html(entry, folder, self.app_license))

    def open_folder(self) -> None:
        folder = self.core.paths.licenses
        if folder.is_dir():
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(folder)))
