"""Main window: file list, output format, settings, batch conversion with progress."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from PySide6.QtCore import (
    QCoreApplication,
    QDeadlineTimer,
    QEventLoop,
    QSize,
    Qt,
    QTimer,
    QUrl,
    Signal,
)
from PySide6.QtGui import QAction, QDesktopServices, QKeySequence, QPainter
from PySide6.QtWidgets import (
    QAbstractItemView,
    QCheckBox,
    QComboBox,
    QFileDialog,
    QFormLayout,
    QGroupBox,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QPushButton,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from universal_converter import APP_NAME, __version__, formats, updates
from universal_converter.adapters.pdf2docx import BEST_EFFORT_NOTE
from universal_converter.batch import collect_files, plan_tasks
from universal_converter.core import ConverterCore
from universal_converter.formats import FAMILY_LABELS, Family
from universal_converter.jobs import STATE_LABELS, JobQueue, JobState
from universal_converter.presets import (
    COMPRESSION_LABELS,
    DEFAULT_PDF_DPI,
    PDF_DPI_CHOICES,
    PDF_DPI_LABELS,
    QUALITY_LABELS,
    RESOLUTION_LABELS,
    Compression,
    ConversionSettings,
    Quality,
    Resolution,
    parse_time,
)
from universal_converter.settings import AppSettings
from universal_converter.ui.dialogs import EnginesDialog, LicensesDialog, about_text
from universal_converter.ui.updater import UpdateController

log = logging.getLogger(__name__)
TIME_HELP = "use 90, 1:30 or 1:02:30"

COL_NAME, COL_TYPE, COL_SIZE, COL_FOLDER, COL_STATUS, COL_PROGRESS = range(6)
HINT_WARNING = "color: #a05a00;"
HINT_INFO = "color: palette(placeholder-text);"
HEADERS = ["File", "Type", "Size", "Folder", "Status", "Progress"]


def human_size(size: int) -> str:
    value = float(size)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{value:.0f} {unit}" if unit == "B" else f"{value:.1f} {unit}"
        value /= 1024
    return f"{size} B"  # pragma: no cover


def format_label(fmt_id: str, input_ids: set[str]) -> str:
    """Text of an output format in the list ("PDF - Compress PDF" for PDF inputs)."""
    fmt = formats.get(fmt_id)
    if fmt_id == "pdf" and input_ids == {"pdf"}:
        return "PDF - Compress PDF  (Documents)"
    if fmt_id == "docx" and input_ids == {"pdf"}:
        return "DOCX - Word, best effort  (Documents)"
    return f"{fmt.display}  ({FAMILY_LABELS[fmt.family]})"


def format_hint(fmt_id: str, input_ids: set[str]) -> str:
    """A short note on what a conversion does, or ""."""
    if "pdf" in input_ids and fmt_id in ("png", "jpg", "tiff"):
        return (
            "One image per page: a PDF with several pages gives a folder named after "
            "the file. Set the resolution with 'PDF pages'."
        )
    if "pdf" in input_ids and fmt_id == "docx":
        return BEST_EFFORT_NOTE
    if "pdf" in input_ids and fmt_id == "txt":
        return "Extracts the text layer. Scanned PDFs have no text (no OCR)."
    if fmt_id == "pdf" and "pdf" in input_ids:
        return (
            "PDF files are compressed (pictures downsampled) according to Quality. "
            "If a file cannot be made smaller, it is copied as is."
        )
    if fmt_id == "md" and input_ids & {"docx", "odt", "rtf", "html"}:
        return "Markdown keeps the text structure (headings, lists, tables), not the layout."
    return ""


@dataclass
class Row:
    path: Path
    fmt: formats.Format
    bar: QProgressBar


class FileTable(QTableWidget):
    """File list that accepts dropped files and folders."""

    paths_dropped = Signal(list)

    def __init__(self, parent: QWidget | None = None) -> None:
        super().__init__(0, len(HEADERS), parent)
        self.setHorizontalHeaderLabels(HEADERS)
        self.setAcceptDrops(True)
        self.setDragDropMode(QAbstractItemView.DropOnly)
        self.setSelectionBehavior(QAbstractItemView.SelectRows)
        self.setEditTriggers(QAbstractItemView.NoEditTriggers)
        self.setAlternatingRowColors(True)
        self.verticalHeader().setVisible(False)
        self.setWordWrap(False)
        header = self.horizontalHeader()
        header.setSectionResizeMode(COL_NAME, QHeaderView.Stretch)
        header.setSectionResizeMode(COL_FOLDER, QHeaderView.Stretch)
        for col in (COL_TYPE, COL_SIZE):
            header.setSectionResizeMode(col, QHeaderView.ResizeToContents)
        header.setSectionResizeMode(COL_STATUS, QHeaderView.Interactive)
        header.setSectionResizeMode(COL_PROGRESS, QHeaderView.Fixed)
        self.setColumnWidth(COL_STATUS, 160)
        self.setColumnWidth(COL_PROGRESS, 130)

    def _local_paths(self, event) -> list[str]:
        mime = event.mimeData()
        if not mime.hasUrls():
            return []
        return [u.toLocalFile() for u in mime.urls() if u.isLocalFile()]

    def dragEnterEvent(self, event):
        if self._local_paths(event):
            event.acceptProposedAction()
        else:
            event.ignore()

    def dragMoveEvent(self, event):
        if self._local_paths(event):
            event.acceptProposedAction()
        else:
            event.ignore()

    def dropEvent(self, event):
        paths = self._local_paths(event)
        if paths:
            event.acceptProposedAction()
            self.paths_dropped.emit(paths)
        else:
            event.ignore()

    def paintEvent(self, event):
        super().paintEvent(event)
        if self.rowCount() == 0:
            painter = QPainter(self.viewport())
            painter.setPen(self.palette().placeholderText().color())
            painter.drawText(
                self.viewport().rect(),
                Qt.AlignCenter,
                "Drop files or folders here\nor use Add Files… / Add Folder…",
            )


class MainWindow(QMainWindow):
    def __init__(self, core: ConverterCore, settings: AppSettings | None = None) -> None:
        super().__init__()
        self.core = core
        self.paths = core.paths
        self.settings = settings or AppSettings.load(self.paths.settings_file)
        self.rows: list[Row] = []
        self.row_by_job: dict[int, int] = {}
        self.last_output_dirs: list[Path] = []
        self.queue = JobQueue(core.registry, parent=self)
        self.queue.job_started.connect(self._on_job_started)
        self.queue.job_progress.connect(self._on_job_progress)
        self.queue.job_finished.connect(self._on_job_finished)
        self.queue.overall_progress.connect(self._on_overall_progress)
        self.queue.all_finished.connect(self._on_all_finished)
        self.restart_requested = False
        self.updater = UpdateController(
            self, self.paths, core.registry, is_busy=lambda: self.queue.running
        )
        self.updater.engines_changed.connect(self._on_engines_changed)
        self.updater.restart_requested.connect(self.restart_for_update)

        self.setWindowTitle(APP_NAME)
        self.setMinimumSize(QSize(820, 560))
        self.resize(1000, 680)
        self._build_menu()
        self._build_ui()
        self._load_settings()
        self._refresh_formats()
        self._update_buttons()
        self._show_engine_status()

    # ------------------------------------------------------------------ construction

    def _build_menu(self) -> None:
        file_menu = self.menuBar().addMenu("&File")
        self.act_add_files = QAction("Add &Files…", self, shortcut=QKeySequence.Open)
        self.act_add_files.triggered.connect(self.add_files_dialog)
        self.act_add_folder = QAction("Add F&older…", self, shortcut=QKeySequence("Ctrl+Shift+O"))
        self.act_add_folder.triggered.connect(self.add_folder_dialog)
        act_exit = QAction("E&xit", self, shortcut=QKeySequence.Quit)
        act_exit.triggered.connect(self.close)
        file_menu.addAction(self.act_add_files)
        file_menu.addAction(self.act_add_folder)
        file_menu.addSeparator()
        file_menu.addAction(act_exit)

        help_menu = self.menuBar().addMenu("&Help")
        act_engines = QAction("&Engines…", self)
        act_engines.triggered.connect(self.show_engines)
        act_licenses = QAction("&Licenses", self)
        act_licenses.triggered.connect(self.open_licenses)
        act_about = QAction("&About", self)
        act_about.triggered.connect(self.show_about)
        self.act_check_updates = QAction("Check for &Updates…", self)
        self.act_check_updates.triggered.connect(self.check_for_updates)
        self.act_auto_updates = QAction("Check for Updates at &Startup", self, checkable=True)
        self.act_auto_updates.setChecked(self.settings.check_updates)
        self.act_auto_updates.toggled.connect(self._on_auto_updates_toggled)
        help_menu.addAction(act_engines)
        help_menu.addAction(act_licenses)
        help_menu.addSeparator()
        help_menu.addAction(self.act_check_updates)
        help_menu.addAction(self.act_auto_updates)
        help_menu.addSeparator()
        help_menu.addAction(act_about)

    def _build_ui(self) -> None:
        central = QWidget(self)
        root = QVBoxLayout(central)

        # Input row
        top = QHBoxLayout()
        self.btn_add_files = QPushButton("Add Files…")
        self.btn_add_files.clicked.connect(self.add_files_dialog)
        self.btn_add_folder = QPushButton("Add Folder…")
        self.btn_add_folder.clicked.connect(self.add_folder_dialog)
        self.chk_subfolders = QCheckBox("Include subfolders")
        self.chk_subfolders.setToolTip("Also add files from the folders inside the chosen folder.")
        self.btn_remove = QPushButton("Remove")
        self.btn_remove.setToolTip("Remove the selected files from the list (Delete)")
        self.btn_remove.clicked.connect(self.remove_selected)
        self.btn_clear = QPushButton("Clear")
        self.btn_clear.clicked.connect(self.clear_files)
        top.addWidget(self.btn_add_files)
        top.addWidget(self.btn_add_folder)
        top.addWidget(self.chk_subfolders)
        top.addStretch(1)
        top.addWidget(self.btn_remove)
        top.addWidget(self.btn_clear)
        root.addLayout(top)

        self.table = FileTable(self)
        self.table.paths_dropped.connect(self.add_paths)
        self.table.itemSelectionChanged.connect(self._update_buttons)
        act_delete = QAction(self.table)
        act_delete.setShortcut(QKeySequence.Delete)
        act_delete.triggered.connect(self.remove_selected)
        self.table.addAction(act_delete)
        root.addWidget(self.table, 1)

        # Output + settings
        middle = QHBoxLayout()
        out_box = QGroupBox("Output")
        out_form = QFormLayout(out_box)
        self.cmb_format = QComboBox()
        self.cmb_format.setMinimumWidth(260)
        self.cmb_format.currentIndexChanged.connect(self._update_buttons)
        self.cmb_format.currentIndexChanged.connect(self._update_format_hint)
        out_form.addRow("Output format:", self.cmb_format)
        self.lbl_hint = QLabel()
        self.lbl_hint.setWordWrap(True)
        self.lbl_hint.hide()
        out_form.addRow("", self.lbl_hint)

        folder_row = QHBoxLayout()
        self.edit_output = QLineEdit()
        self.edit_output.setPlaceholderText("Choose a folder for the converted files")
        self.edit_output.textChanged.connect(self._update_buttons)
        self.btn_browse = QPushButton("Browse…")
        self.btn_browse.clicked.connect(self.browse_output)
        folder_row.addWidget(self.edit_output, 1)
        folder_row.addWidget(self.btn_browse)
        out_form.addRow("Output folder:", folder_row)
        self.chk_same = QCheckBox("Same as source (next to each original file)")
        self.chk_same.toggled.connect(self._on_same_toggled)
        out_form.addRow("", self.chk_same)
        middle.addWidget(out_box, 3)

        set_box = QGroupBox("Settings")
        set_form = QFormLayout(set_box)
        self.cmb_quality = QComboBox()
        for q in Quality:
            self.cmb_quality.addItem(QUALITY_LABELS[q], q.value)
        self.cmb_quality.setToolTip(
            "High: best quality, bigger files. When only the container changes (e.g. MKV "
            "to MP4), High copies the streams without re-encoding.\n"
            "Medium: good balance.\nSmall file: lower quality, smaller files.\n"
            "Compress PDF: High keeps print quality, Medium suits reading on screen, "
            "Small file gives the smallest PDF."
        )
        self.cmb_resolution = QComboBox()
        for r in Resolution:
            self.cmb_resolution.addItem(RESOLUTION_LABELS[r], r.value)
        self.cmb_resolution.setToolTip(
            "Maximum size of the longest side for videos and images. Smaller files are "
            "never enlarged. Animated GIFs use a small width unless a size is chosen."
        )
        self.cmb_compression = QComboBox()
        for c in Compression:
            self.cmb_compression.addItem(COMPRESSION_LABELS[c], c.value)
        self.cmb_compression.setToolTip(
            "Encoder effort: Maximum gives smaller files (video, PNG, WebP, FLAC) "
            "but takes longer. It never lowers the quality."
        )
        set_form.addRow("Quality:", self.cmb_quality)
        set_form.addRow("Resolution:", self.cmb_resolution)
        self.cmb_dpi = QComboBox()
        for dpi in PDF_DPI_CHOICES:
            self.cmb_dpi.addItem(PDF_DPI_LABELS[dpi], dpi)
        self.cmb_dpi.setToolTip(
            "Resolution of the images made from PDF pages (PDF to PNG, JPG or TIFF). "
            "Higher values give sharper but much bigger images."
        )
        set_form.addRow("Compression:", self.cmb_compression)
        set_form.addRow("PDF pages:", self.cmb_dpi)

        trim_row = QHBoxLayout()
        self.edit_trim_start = QLineEdit()
        self.edit_trim_start.setPlaceholderText("Start, e.g. 0:30")
        self.edit_trim_end = QLineEdit()
        self.edit_trim_end.setPlaceholderText("End, e.g. 1:45")
        for edit in (self.edit_trim_start, self.edit_trim_end):
            edit.setClearButtonEnabled(True)
            edit.setToolTip(
                "Keep only part of every video, animated GIF and audio file of the batch.\n"
                "Times are in the original file: seconds (90), minutes:seconds (1:30) or "
                "hours:minutes:seconds (1:02:30.5).\nLeave Start empty to begin at the "
                "start, End empty to go to the end. Images and documents are not affected."
            )
            edit.textChanged.connect(self._update_trim_state)
        trim_row.addWidget(self.edit_trim_start)
        trim_row.addWidget(QLabel("to"))
        trim_row.addWidget(self.edit_trim_end)
        set_form.addRow("Trim:", trim_row)
        self.chk_gpu = QCheckBox("Use GPU encoding when available")
        self.chk_gpu.setToolTip(
            "Encode MP4, MOV and MKV (H.264) with the graphics card (NVIDIA, Intel Quick "
            "Sync or AMD) when one works on this PC: much faster, files slightly bigger at "
            "the same quality.\nUncheck to always use the CPU (x264). Without a usable GPU "
            "the CPU is used automatically."
        )
        set_form.addRow("", self.chk_gpu)
        middle.addWidget(set_box, 2)
        root.addLayout(middle)

        # Progress + actions
        bottom = QHBoxLayout()
        self.progress = QProgressBar()
        self.progress.setRange(0, 1000)
        self.progress.setValue(0)
        self.progress.setTextVisible(True)
        self.progress.setFormat("%p%")
        self.lbl_status = QLabel()
        self.btn_open_output = QPushButton("Open Output Folder")
        self.btn_open_output.clicked.connect(self.open_output_folder)
        self.btn_convert = QPushButton("Convert")
        self.btn_convert.setDefault(True)
        self.btn_convert.setMinimumWidth(110)
        self.btn_convert.clicked.connect(self.start_conversion)
        self.btn_cancel = QPushButton("Cancel")
        self.btn_cancel.clicked.connect(self.cancel_conversion)
        bottom.addWidget(self.progress, 2)
        bottom.addWidget(self.lbl_status, 3)
        bottom.addWidget(self.btn_open_output)
        bottom.addWidget(self.btn_convert)
        bottom.addWidget(self.btn_cancel)
        root.addLayout(bottom)

        self.setCentralWidget(central)

    # ------------------------------------------------------------------ settings

    def _load_settings(self) -> None:
        s = self.settings
        self.chk_subfolders.setChecked(s.include_subfolders)
        self.edit_output.setText(s.output_dir)
        self.chk_same.setChecked(s.same_as_source)
        self._on_same_toggled(s.same_as_source)
        c = s.conversion
        self.cmb_quality.setCurrentIndex(max(0, self.cmb_quality.findData(c.quality.value)))
        self.cmb_resolution.setCurrentIndex(
            max(0, self.cmb_resolution.findData(c.resolution.value))
        )
        self.cmb_compression.setCurrentIndex(
            max(0, self.cmb_compression.findData(c.compression.value))
        )
        self.chk_gpu.setChecked(c.gpu)
        dpi_index = self.cmb_dpi.findData(c.pdf_dpi)
        self.cmb_dpi.setCurrentIndex(
            dpi_index if dpi_index >= 0 else self.cmb_dpi.findData(DEFAULT_PDF_DPI)
        )

    def trim_times(self) -> tuple[float | None, float | None]:
        """(start, end) from the Trim fields; raises ValueError with a message."""
        try:
            start = parse_time(self.edit_trim_start.text())
        except ValueError:
            raise ValueError(f"The trim start time is not valid ({TIME_HELP}).") from None
        try:
            end = parse_time(self.edit_trim_end.text())
        except ValueError:
            raise ValueError(f"The trim end time is not valid ({TIME_HELP}).") from None
        if start is not None and end is not None and end <= start:
            raise ValueError("The trim end time must be after the start time.")
        return start, end

    def _update_trim_state(self) -> None:
        """Show invalid trim times in red while typing."""
        for edit in (self.edit_trim_start, self.edit_trim_end):
            try:
                parse_time(edit.text())
                ok = True
            except ValueError:
                ok = False
            edit.setStyleSheet("" if ok else "color: #c0392b;")

    def conversion_settings(self) -> ConversionSettings:
        try:
            start, end = self.trim_times()
        except ValueError:
            start = end = None
        return ConversionSettings(
            quality=Quality(self.cmb_quality.currentData()),
            resolution=Resolution(self.cmb_resolution.currentData()),
            compression=Compression(self.cmb_compression.currentData()),
            pdf_dpi=int(self.cmb_dpi.currentData() or DEFAULT_PDF_DPI),
            trim_start=start,
            trim_end=end,
            gpu=self.chk_gpu.isChecked(),
        )

    def _save_settings(self) -> None:
        s = self.settings
        s.include_subfolders = self.chk_subfolders.isChecked()
        s.output_dir = self.edit_output.text().strip()
        s.same_as_source = self.chk_same.isChecked()
        fmt = self.cmb_format.currentData()
        if fmt:
            s.last_format = fmt
        s.conversion = self.conversion_settings()
        s.save(self.paths.settings_file)

    # ------------------------------------------------------------------ files

    def add_files_dialog(self) -> None:
        exts = sorted(
            {
                f"*.{ext}"
                for fid in self.core.supported_inputs()
                for ext in formats.get(fid).extensions
            }
        )
        filters = f"Supported files ({' '.join(exts)});;All files (*.*)"
        files, _ = QFileDialog.getOpenFileNames(
            self, "Add Files", self.settings.last_input_dir, filters
        )
        if files:
            self.settings.last_input_dir = str(Path(files[0]).parent)
            self.add_paths(files)

    def add_folder_dialog(self) -> None:
        folder = QFileDialog.getExistingDirectory(self, "Add Folder", self.settings.last_input_dir)
        if folder:
            self.settings.last_input_dir = folder
            self.add_paths([folder])

    def add_paths(self, paths: list[str]) -> None:
        if self.queue.running:
            return
        collected = collect_files(
            paths, self.core.supported_inputs(), recursive=self.chk_subfolders.isChecked()
        )
        existing = {r.path.resolve() for r in self.rows}
        added = 0
        self.table.setUpdatesEnabled(False)
        try:
            for path in collected.files:
                key = path.resolve()
                if key in existing:
                    continue
                existing.add(key)
                self._append_row(path)
                added += 1
        finally:
            self.table.setUpdatesEnabled(True)
        parts = []
        if added:
            parts.append(f"{added} file{'s' if added != 1 else ''} added.")
        elif collected.files:
            parts.append("These files are already in the list.")
        if collected.unsupported:
            n = len(collected.unsupported)
            parts.append(f"{n} unsupported file{'s' if n != 1 else ''} skipped.")
        if not parts:
            parts.append("No files found.")
        self.lbl_status.setText(" ".join(parts))
        self._refresh_formats()
        self._update_buttons()

    def _append_row(self, path: Path) -> None:
        fmt = formats.detect(path)
        assert fmt is not None
        row = self.table.rowCount()
        self.table.insertRow(row)
        try:
            size = human_size(path.stat().st_size)
        except OSError:
            size = "?"
        name = QTableWidgetItem(path.name)
        name.setToolTip(str(path))
        self.table.setItem(row, COL_NAME, name)
        self.table.setItem(row, COL_TYPE, QTableWidgetItem(fmt.id.upper()))
        size_item = QTableWidgetItem(size)
        size_item.setTextAlignment(Qt.AlignRight | Qt.AlignVCenter)
        self.table.setItem(row, COL_SIZE, size_item)
        folder = QTableWidgetItem(str(path.parent))
        folder.setToolTip(str(path.parent))
        self.table.setItem(row, COL_FOLDER, folder)
        self.table.setItem(row, COL_STATUS, QTableWidgetItem(""))
        bar = QProgressBar()
        bar.setRange(0, 1000)
        bar.setValue(0)
        bar.setTextVisible(False)
        bar.setMaximumHeight(14)
        holder = QWidget()
        lay = QVBoxLayout(holder)
        lay.setContentsMargins(6, 0, 6, 0)
        lay.addWidget(bar)
        self.table.setCellWidget(row, COL_PROGRESS, holder)
        self.rows.append(Row(path, fmt, bar))

    def remove_selected(self) -> None:
        if self.queue.running:
            return
        selected = sorted({i.row() for i in self.table.selectedIndexes()}, reverse=True)
        for row in selected:
            self.table.removeRow(row)
            del self.rows[row]
        self._refresh_formats()
        self._update_buttons()

    def clear_files(self) -> None:
        if self.queue.running:
            return
        self.table.setRowCount(0)
        self.rows.clear()
        self.progress.setValue(0)
        self.lbl_status.clear()
        self._refresh_formats()
        self._update_buttons()

    # ------------------------------------------------------------------ formats

    def _refresh_formats(self) -> None:
        current = self.cmb_format.currentData() or self.settings.last_format
        input_ids = {r.fmt.id for r in self.rows}
        outputs = self.core.matrix.common_outputs(input_ids)
        self.cmb_format.blockSignals(True)
        self.cmb_format.clear()
        last_family: Family | None = None
        for fid in outputs:
            fmt = formats.get(fid)
            if last_family is not None and fmt.family is not last_family:
                self.cmb_format.insertSeparator(self.cmb_format.count())
            last_family = fmt.family
            self.cmb_format.addItem(format_label(fid, input_ids), fid)
        index = self.cmb_format.findData(current) if current else -1
        self.cmb_format.setCurrentIndex(index if index >= 0 else (0 if outputs else -1))
        self.cmb_format.blockSignals(False)

        if not self.rows:
            self.cmb_format.setPlaceholderText("Add files first")
            self.lbl_hint.hide()
        elif not outputs:
            self.cmb_format.setPlaceholderText("No common output format")
            self.lbl_hint.setStyleSheet(HINT_WARNING)
            self.lbl_hint.setText(
                "The selected files have no output format in common. Convert one type of "
                "file at a time (e.g. remove the documents to convert the images)."
            )
            self.lbl_hint.show()
        else:
            self.lbl_hint.hide()
        self._update_format_hint()
        self._update_buttons()

    def _update_format_hint(self) -> None:
        """Explain what a few special outputs do (shown under the format list)."""
        if not self.rows or self.cmb_format.currentData() is None:
            return
        hint = format_hint(self.cmb_format.currentData(), {r.fmt.id for r in self.rows})
        self.lbl_hint.setStyleSheet(HINT_WARNING if hint == BEST_EFFORT_NOTE else HINT_INFO)
        self.lbl_hint.setText(hint)
        self.lbl_hint.setVisible(bool(hint))

    # ------------------------------------------------------------------ output folder

    def _on_same_toggled(self, checked: bool) -> None:
        self.edit_output.setEnabled(not checked and not self.queue.running)
        self.btn_browse.setEnabled(not checked and not self.queue.running)
        self._update_buttons()

    def browse_output(self) -> None:
        start = self.edit_output.text().strip() or self.settings.last_input_dir
        folder = QFileDialog.getExistingDirectory(self, "Output Folder", start)
        if folder:
            self.edit_output.setText(str(Path(folder)))

    def output_dir(self) -> Path | None:
        """Chosen output folder, or None for "same as source"."""
        if self.chk_same.isChecked():
            return None
        text = self.edit_output.text().strip()
        return Path(text) if text else None

    def open_output_folder(self) -> None:
        folder = self.output_dir()
        if folder is None and self.last_output_dirs:
            folder = self.last_output_dirs[0]
        if folder is None and self.rows:
            folder = self.rows[0].path.parent
        if folder is not None and folder.is_dir():
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(folder)))

    # ------------------------------------------------------------------ conversion

    def _update_buttons(self) -> None:
        running = self.queue.running
        has_rows = bool(self.rows)
        has_format = self.cmb_format.currentData() is not None
        has_output = self.chk_same.isChecked() or bool(self.edit_output.text().strip())
        self.btn_convert.setEnabled(not running and has_rows and has_format and has_output)
        self.btn_cancel.setEnabled(running)
        for w in (
            self.btn_add_files,
            self.btn_add_folder,
            self.chk_subfolders,
            self.btn_clear,
            self.cmb_format,
            self.chk_same,
            self.cmb_quality,
            self.cmb_resolution,
            self.cmb_compression,
            self.cmb_dpi,
            self.edit_trim_start,
            self.edit_trim_end,
            self.chk_gpu,
        ):
            w.setEnabled(not running)
        self.act_add_files.setEnabled(not running)
        self.act_add_folder.setEnabled(not running)
        self.btn_remove.setEnabled(not running and bool(self.table.selectedIndexes()))
        same = self.chk_same.isChecked()
        self.edit_output.setEnabled(not running and not same)
        self.btn_browse.setEnabled(not running and not same)
        self.table.setAcceptDrops(not running)
        if not self.btn_convert.isEnabled() and not running and has_rows and has_format:
            self.btn_convert.setToolTip("Choose an output folder or tick 'Same as source'.")
        else:
            self.btn_convert.setToolTip("")

    def start_conversion(self) -> None:
        output_id = self.cmb_format.currentData()
        if not output_id or not self.rows or self.queue.running:
            return
        try:
            self.trim_times()
        except ValueError as exc:
            QMessageBox.warning(self, APP_NAME, str(exc))
            return
        out_dir = self.output_dir()
        if out_dir is not None:
            try:
                out_dir.mkdir(parents=True, exist_ok=True)
            except OSError as exc:
                QMessageBox.warning(
                    self, APP_NAME, f"Cannot create the output folder:\n{out_dir}\n\n{exc}"
                )
                return
        self._save_settings()

        planned, skipped = plan_tasks(
            [r.path for r in self.rows],
            output_id,
            self.core.matrix,
            self.conversion_settings(),
            out_dir,
        )
        self.queue.clear()
        self.row_by_job.clear()
        row_by_path = {r.path: i for i, r in enumerate(self.rows)}
        for i in range(len(self.rows)):
            self._set_row(i, "", 0)
        for src, reason in skipped:
            self._set_row(row_by_path[src], f"Skipped: {reason}", 0)
        for item in planned:
            adapter = self.core.adapters[item.adapter]
            job = self.queue.add(item.task, adapter)
            self.row_by_job[job.id] = row_by_path[item.task.source]
            self._set_row(self.row_by_job[job.id], STATE_LABELS[JobState.PENDING], 0)
        self.last_output_dirs = sorted({p.task.output.parent for p in planned})
        if not planned:
            self.lbl_status.setText("Nothing to convert.")
            return
        self.progress.setValue(0)
        self.lbl_status.setText(f"Converting {len(planned)} file(s)…")
        self.queue.start()
        self._update_buttons()

    def cancel_conversion(self) -> None:
        if self.queue.running:
            self.lbl_status.setText("Cancelling…")
            self.queue.cancel()

    def _set_row(self, row: int, status: str, value: int | None, tooltip: str = "") -> None:
        item = self.table.item(row, COL_STATUS)
        if item is not None:
            item.setText(status)
            item.setToolTip(tooltip or status)
        bar = self.rows[row].bar
        if value is None:
            bar.setRange(0, 0)  # busy indicator
        else:
            bar.setRange(0, 1000)
            bar.setValue(value)

    def _on_job_started(self, job_id: int) -> None:
        row = self.row_by_job.get(job_id)
        if row is not None:
            self._set_row(row, STATE_LABELS[JobState.RUNNING], None)

    def _on_job_progress(self, job_id: int, value: float) -> None:
        row = self.row_by_job.get(job_id)
        if row is not None:
            bar = self.rows[row].bar
            if bar.maximum() == 0:
                bar.setRange(0, 1000)
            bar.setValue(int(value * 1000))
            item = self.table.item(row, COL_STATUS)
            if item is not None and value < 1:
                item.setText(f"{STATE_LABELS[JobState.RUNNING]} {value:.0%}")

    def _on_job_finished(self, job_id: int, state: str, message: str) -> None:
        row = self.row_by_job.get(job_id)
        if row is None:
            return
        job = self.queue.job(job_id)
        st = JobState(state)
        if st is JobState.DONE:
            self._set_row(row, "Done", 1000, f"Saved as {job.task.output}")
        elif st is JobState.FAILED:
            self._set_row(row, f"Failed: {message}", 0, message)
        else:
            self._set_row(row, STATE_LABELS[st], 0)

    def _on_overall_progress(self, value: float) -> None:
        self.progress.setValue(int(value * 1000))

    def _on_all_finished(self) -> None:
        counts = self.queue.counts()
        parts = [f"{counts[JobState.DONE]} converted"]
        if counts[JobState.FAILED]:
            parts.append(f"{counts[JobState.FAILED]} failed")
        if counts[JobState.CANCELLED]:
            parts.append(f"{counts[JobState.CANCELLED]} cancelled")
        self.lbl_status.setText(", ".join(parts) + ".")
        if counts[JobState.FAILED]:
            self.lbl_status.setToolTip("Hover over a failed file to see the reason.")
        self._update_buttons()

    # ------------------------------------------------------------------ help

    def _show_engine_status(self) -> None:
        missing = self.core.missing()
        if missing:
            names = ", ".join(f"{label} ({purpose})" for label, purpose in missing)
            self.statusBar().showMessage(
                f"Engines not installed: {names}. These formats are hidden. "
                "Install them from Help > Engines."
            )
        else:
            self.statusBar().showMessage("Ready")

    def show_engines(self) -> None:
        dialog = EnginesDialog(self.core, self)
        dialog.install_requested.connect(self.install_engines)
        dialog.exec()

    # ------------------------------------------------------------------ updates

    def start_update_check(self, update_message: str | None = None) -> None:
        """Called once the window is shown: report a finished update, check for new ones."""
        if update_message:
            QMessageBox.information(self, APP_NAME, update_message)
        if self.settings.check_updates:
            QTimer.singleShot(1500, lambda: self.updater.check(manual=False))

    def check_for_updates(self) -> None:
        self.updater.check(manual=True)

    def install_engines(self) -> None:
        self.updater.check(manual=True, include_missing=True)

    def _on_auto_updates_toggled(self, checked: bool) -> None:
        self.settings.check_updates = checked
        self._save_settings()

    def _on_engines_changed(self) -> None:
        self._refresh_formats()
        self._update_buttons()
        self._show_engine_status()

    def restart_for_update(self) -> None:
        """Quit with the exit code that makes the launcher apply the update."""
        self.restart_requested = True
        if self.close():
            QCoreApplication.exit(updates.RESTART_EXIT_CODE)
        else:
            self.restart_requested = False

    def open_licenses(self) -> None:
        LicensesDialog(self.core, self).exec()

    def show_about(self) -> None:
        QMessageBox.about(self, f"About {APP_NAME}", about_text(self.core))

    # ------------------------------------------------------------------ window

    def closeEvent(self, event) -> None:
        if self.queue.running:
            answer = QMessageBox.question(
                self,
                APP_NAME,
                "A conversion is running. Stop it and quit?",
                QMessageBox.Yes | QMessageBox.No,
                QMessageBox.No,
            )
            if answer != QMessageBox.Yes:
                event.ignore()
                return
            self.queue.cancel()
            # Let the killed processes report back so .uc-part files are removed.
            deadline = QDeadlineTimer(5000)
            while self.queue.running and not deadline.hasExpired():
                QCoreApplication.processEvents(QEventLoop.AllEvents, 100)
        self._save_settings()
        event.accept()


__all__ = ["MainWindow", "__version__"]
