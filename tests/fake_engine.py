"""Fake engine used by the job queue tests.

Usage: python fake_engine.py <mode> <output> [seconds] [log]
  ok      print progress lines, write "data" to <output>
  fail    write an error on stderr and exit with code 3
  sleep   log start/end times to [log], sleep [seconds], then behave like ok
  empty   exit 0 without writing anything
"""

import sys
import time
from pathlib import Path

mode, output = sys.argv[1], Path(sys.argv[2])
if mode == "fail":
    sys.stderr.write("first line\nsomething went wrong\n")
    sys.exit(3)
if mode == "sleep":
    seconds = float(sys.argv[3])
    log = Path(sys.argv[4])
    with log.open("a") as fh:
        fh.write(f"start {time.monotonic()}\n")
    time.sleep(seconds)
    with log.open("a") as fh:
        fh.write(f"end {time.monotonic()}\n")
if mode == "empty":
    sys.exit(0)
for p in ("0.25", "0.5", "0.75"):
    print(f"p={p}", flush=True)
output.write_text("data")
print("p=1", flush=True)
