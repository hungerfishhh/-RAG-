from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from .chunking import KnowledgeChunk
from .guardrails import Evidence


class JsonVectorStore:
    def __init__(self, directory: Path) -> None:
        self.directory = directory
        self.chunks_path = directory / "chunks.json"
        self.vectors_path = directory / "vectors.npy"

    def count(self) -> int:
        return len(self.load_chunks())

    def reset(self) -> None:
        if self.chunks_path.exists():
            self.chunks_path.unlink()
        if self.vectors_path.exists():
            self.vectors_path.unlink()

    def add(self, chunks: list[KnowledgeChunk], vectors: np.ndarray) -> None:
        self.directory.mkdir(parents=True, exist_ok=True)
        existing_chunks = self.load_chunks()
        existing_vectors = self.load_vectors()

        all_chunks = existing_chunks + chunks
        if existing_vectors.size:
            all_vectors = np.vstack([existing_vectors, vectors])
        else:
            all_vectors = vectors

        self.chunks_path.write_text(
            json.dumps([chunk.__dict__ for chunk in all_chunks], ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        np.save(self.vectors_path, all_vectors.astype(np.float32))

    def search(self, query_vector: np.ndarray, top_k: int) -> list[KnowledgeChunk]:
        return [item.chunk for item in self.search_with_scores(query_vector, top_k)]

    def search_with_scores(self, query_vector: np.ndarray, top_k: int) -> list[Evidence]:
        chunks = self.load_chunks()
        vectors = self.load_vectors()
        if not chunks or vectors.size == 0:
            return []

        query = query_vector.reshape(1, -1).astype(np.float32)
        scores = (vectors @ query.T).reshape(-1)
        ranked = np.argsort(scores)[::-1][:top_k]
        return [Evidence(chunk=chunks[index], score=float(scores[index])) for index in ranked]

    def load_chunks(self) -> list[KnowledgeChunk]:
        if not self.chunks_path.exists():
            return []
        raw = json.loads(self.chunks_path.read_text(encoding="utf-8"))
        return [KnowledgeChunk(**item) for item in raw]

    def load_vectors(self) -> np.ndarray:
        if not self.vectors_path.exists():
            return np.zeros((0, 0), dtype=np.float32)
        return np.load(self.vectors_path)
