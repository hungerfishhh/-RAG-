from __future__ import annotations

from dataclasses import replace
from pathlib import Path

from .config import get_settings
from .services import update_knowledge_status
from real_estate_rag.documents import load_documents_from_path
from real_estate_rag.rag import RealEstateRAG


def build_rag() -> RealEstateRAG:
    settings = get_settings()
    config = replace(settings.rag_config, vector_store_dir=str(settings.vector_store_dir))
    return RealEstateRAG.from_config(config)


def index_knowledge_file(file_id: int, storage_path: str) -> int:
    update_knowledge_status(file_id, "processing")
    try:
        chunks = load_documents_from_path(Path(storage_path))
        rag = build_rag()
        rag.ingest(chunks)
        update_knowledge_status(file_id, "indexed", chunk_count=len(chunks))
        return len(chunks)
    except Exception as exc:
        update_knowledge_status(file_id, "failed", error_message=str(exc))
        raise
