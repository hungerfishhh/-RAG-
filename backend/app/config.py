from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIR = PROJECT_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from real_estate_rag.config import AppConfig as RAGConfig


class Settings:
    def __init__(self) -> None:
        self.project_root = PROJECT_ROOT
        self.database_path = PROJECT_ROOT / "data" / "real_estate_system.db"
        self.upload_dir = PROJECT_ROOT / "uploads" / "knowledge"
        self.vector_store_dir = PROJECT_ROOT / ".vector_store"
        self.rag_config = RAGConfig.from_env()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
