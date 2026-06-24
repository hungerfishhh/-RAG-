from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class AppConfig:
    deepseek_api_key: str
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-v4-flash"
    embedding_backend: str = "hash"
    embedding_model: str = "BAAI/bge-small-zh-v1.5"
    vector_store_dir: str = ".vector_store"
    top_k: int = 5
    min_retrieval_score: float = 0.08
    prompt_version: str = "sales_v1"
    log_level: str = "INFO"
    log_file: str = "work/app.log"
    max_context_chars: int = 3500

    @classmethod
    def from_env(cls) -> "AppConfig":
        load_dotenv_if_present()
        return cls(
            deepseek_api_key=os.getenv("DEEPSEEK_API_KEY", ""),
            deepseek_base_url=os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
            deepseek_model=os.getenv("DEEPSEEK_MODEL", "deepseek-v4-flash"),
            embedding_backend=os.getenv("EMBEDDING_BACKEND", "hash"),
            embedding_model=os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-zh-v1.5"),
            vector_store_dir=os.getenv("VECTOR_STORE_DIR", ".vector_store"),
            top_k=_env_int("TOP_K", 5),
            min_retrieval_score=_env_float("MIN_RETRIEVAL_SCORE", 0.08),
            prompt_version=os.getenv("PROMPT_VERSION", "sales_v1"),
            log_level=os.getenv("LOG_LEVEL", "INFO"),
            log_file=os.getenv("LOG_FILE", "work/app.log"),
            max_context_chars=_env_int("MAX_CONTEXT_CHARS", 3500),
        )


def load_dotenv_if_present() -> None:
    env_path = Path(".env")
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        key, value = stripped.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or raw == "":
        return default
    try:
        return float(raw)
    except ValueError:
        return default
