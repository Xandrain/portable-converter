"""Update check and install, driven from the main window.

* at startup (unless turned off) the update manifest is fetched in the background;
  when something is newer, a Yes/No popup lists it;
* Help > Check for Updates does the same on request and also says when everything
  is up to date or the server cannot be reached;
* Help > Engines > Install or Update Engines also offers engines that are not
  installed (the Lite variant ships without LibreOffice and pdf2docx).

Network and disk work runs in a background thread; results come back through Qt
signals (queued to the GUI thread).
"""

from __future__ import annotations

import logging
import threading

from PySide6.QtCore import QObject, Qt, Signal
from PySide6.QtWidgets import QMessageBox, QProgressDialog, QWidget

from universal_converter import APP_NAME, __version__
from universal_converter import updates as upd
from universal_converter.engines import EngineRegistry
from universal_converter.paths import AppPaths

log = logging.getLogger(__name__)


class UpdateController(QObject):
    checked = Signal(object, object, bool, bool)
    """(manifest or None, error message or None, manual, include_missing)"""
    progress = Signal(str, int, int)
    installed = Signal(list, list, bool)
    """(installed descriptions, error messages, app update staged)"""
    engines_changed = Signal()
    restart_requested = Signal()

    def __init__(
        self,
        parent: QWidget,
        paths: AppPaths,
        registry: EngineRegistry,
        *,
        is_busy=lambda: False,
    ) -> None:
        super().__init__(parent)
        self.window = parent
        self.paths = paths
        self.registry = registry
        self.is_busy = is_busy
        self.checking = False
        self.installing = False
        self._cancel = threading.Event()
        self._dialog: QProgressDialog | None = None
        self.checked.connect(self._on_checked)
        self.progress.connect(self._on_progress)
        self.installed.connect(self._on_installed)

    # ------------------------------------------------------------------ check

    def check(self, *, manual: bool, include_missing: bool = False) -> None:
        if self.checking or self.installing:
            return
        self.checking = True

        def work() -> None:
            try:
                manifest = upd.fetch_manifest()
            except upd.UpdateError as exc:
                log.info("update check failed: %s", exc)
                self.checked.emit(None, str(exc), manual, include_missing)
                return
            except Exception as exc:  # never let a thread die silently
                log.exception("update check failed")
                self.checked.emit(None, str(exc), manual, include_missing)
                return
            self.checked.emit(manifest, None, manual, include_missing)

        threading.Thread(target=work, name="update-check", daemon=True).start()

    def _on_checked(self, manifest, error, manual: bool, include_missing: bool) -> None:
        self.checking = False
        if manifest is None:
            if manual:
                QMessageBox.warning(
                    self.window,
                    "Check for Updates",
                    f"Cannot check for updates.\n\n{error}\n\n"
                    "Check the internet connection and try again.",
                )
            return
        found = upd.find_updates(
            manifest,
            self.registry,
            app_updatable=upd.app_updatable(self.paths),
            include_missing=include_missing,
        )
        staged = upd.staged_app_version(self.paths)
        if staged:
            found = [a for a in found if not (a.release.is_app and a.release.version == staged)]
        if not found:
            if manual:
                text = f"{APP_NAME} {__version__} and its engines are up to date."
                if staged:
                    text = (
                        f"Version {staged} is ready and will be installed the next time "
                        f"{APP_NAME} starts."
                    )
                QMessageBox.information(self.window, "Check for Updates", text)
            return
        if self.is_busy():
            if manual:
                QMessageBox.information(
                    self.window,
                    "Check for Updates",
                    "Updates are available. Wait until the conversions are finished, "
                    "then check again.",
                )
            return
        self.ask_and_install(found)

    def ask_and_install(self, found: list[upd.Available]) -> None:
        installs = [a for a in found if a.is_install]
        title = "Install Engines" if installs and len(installs) == len(found) else "Updates"
        lines = "\n".join(f"• {a.describe()}" for a in found)
        question = "Do you want to install them now?" if installs else "Do you want to update now?"
        intro = "Available:" if installs else "New versions are available:"
        answer = QMessageBox.question(
            self.window,
            title,
            f"{intro}\n\n{lines}\n\n{question}",
            QMessageBox.Yes | QMessageBox.No,
            QMessageBox.Yes,
        )
        if answer == QMessageBox.Yes:
            self.install(found)

    # ------------------------------------------------------------------ install

    def install(self, found: list[upd.Available]) -> None:
        if self.installing:
            return
        if self.is_busy():
            QMessageBox.information(
                self.window, APP_NAME, "Wait until the conversions are finished."
            )
            return
        self.installing = True
        self._cancel.clear()
        dialog = QProgressDialog("Preparing…", "Cancel", 0, 0, self.window)
        dialog.setWindowTitle("Updating")
        dialog.setWindowModality(Qt.WindowModal)
        dialog.setMinimumDuration(0)
        dialog.setAutoClose(False)
        dialog.setAutoReset(False)
        dialog.canceled.connect(self._cancel.set)
        dialog.show()
        self._dialog = dialog
        downloads = upd.update_dir(self.paths) / "downloads"

        def report(message: str, done: int, total: int) -> None:
            self.progress.emit(message, done, total)

        def work() -> None:
            done: list[str] = []
            errors: list[str] = []
            app_staged = False
            # Engines first: the app update only takes effect after a restart.
            for item in sorted(found, key=lambda a: a.release.is_app):
                rel = item.release
                if self._cancel.is_set():
                    break
                try:
                    archive = upd.download(
                        rel, downloads, progress=report, cancelled=self._cancel.is_set,
                        label=item.label,
                    )  # fmt: skip
                    report(f"Installing {item.label} {rel.version}…", 0, 0)
                    if rel.is_app:
                        upd.stage_app_update(archive, rel, self.paths)
                        app_staged = True
                    else:
                        upd.install_engine(archive, rel, self.registry)
                    archive.unlink(missing_ok=True)
                    done.append(f"{item.label} {rel.version}")
                except upd.Cancelled:
                    break
                except upd.UpdateError as exc:
                    errors.append(str(exc))
                except Exception as exc:
                    log.exception("update of %s failed", rel.name)
                    errors.append(f"{item.label}: {exc}")
            self.installed.emit(done, errors, app_staged)

        threading.Thread(target=work, name="update-install", daemon=True).start()

    def _on_progress(self, message: str, done: int, total: int) -> None:
        dialog = self._dialog
        if dialog is None:
            return
        if total > 0:
            dialog.setMaximum(1000)
            dialog.setValue(min(1000, int(done * 1000 / total)))
            dialog.setLabelText(f"{message}\n{done / 1048576:.0f} of {total / 1048576:.0f} MB")
        else:
            dialog.setMaximum(0)
            dialog.setLabelText(message)

    def _on_installed(self, done: list[str], errors: list[str], app_staged: bool) -> None:
        self.installing = False
        if self._dialog is not None:
            self._dialog.close()
            self._dialog.deleteLater()
            self._dialog = None
        self.registry.refresh()
        if any(not d.startswith("Universal Converter") for d in done):
            self.engines_changed.emit()
        if errors:
            ok = "\n".join(f"• {d}" for d in done if not d.startswith("Universal"))
            QMessageBox.warning(
                self.window,
                "Updates",
                ("Installed:\n" + ok + "\n\n" if ok else "")
                + "Some updates failed:\n\n"
                + "\n\n".join(errors),
            )
        elif done and not app_staged:
            QMessageBox.information(
                self.window, "Updates", "Installed:\n" + "\n".join(f"• {d}" for d in done)
            )
        if app_staged:
            answer = QMessageBox.question(
                self.window,
                "Updates",
                f"The new version of {APP_NAME} is ready.\n\n"
                "Restart now to finish the update? (Otherwise it is installed the next "
                "time the app starts.)",
                QMessageBox.Yes | QMessageBox.No,
                QMessageBox.Yes,
            )
            if answer == QMessageBox.Yes:
                self.restart_requested.emit()
