# engines/

Third-party conversion engines live here, one subfolder per engine
(`engines/ffmpeg/`, `engines/libreoffice/`, ...).

This folder is **not committed**. Populate it with:

```
python tools/fetch_engines.py
```

The script reads `engines.json`, downloads each pinned archive, verifies its
SHA-256, extracts it here and removes the files the app does not need.
