from __future__ import annotations

import os

import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")


@pytest.fixture(scope="session")
def qapp():
    from PySide6.QtWidgets import QApplication

    app = QApplication.instance() or QApplication([])
    yield app


def run_queue(queue, timeout_s: float = 30.0) -> None:
    """Start a JobQueue and spin the event loop until it finishes."""
    from PySide6.QtCore import QEventLoop, QTimer

    loop = QEventLoop()
    queue.all_finished.connect(loop.quit)
    timer = QTimer()
    timer.setSingleShot(True)
    timer.timeout.connect(loop.quit)
    timer.start(int(timeout_s * 1000))
    queue.start()
    if queue.running:
        loop.exec()
    assert not queue.running, "queue did not finish in time"
