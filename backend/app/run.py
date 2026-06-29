from __future__ import annotations

import os
import sys
from pathlib import Path

import uvicorn

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.database import init_db

if __name__ == "__main__":
    init_db(seed=True)
    reload_enabled = os.getenv("UVICORN_RELOAD", "0") == "1"
    print("Aurelia Skyline backend is starting: http://127.0.0.1:8000/docs", flush=True)
    print("Health check: http://127.0.0.1:8000/api/health", flush=True)
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=reload_enabled)