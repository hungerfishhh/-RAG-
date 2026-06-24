from __future__ import annotations

import uvicorn

from .database import init_db

if __name__ == "__main__":
    init_db(seed=True)
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=True)
