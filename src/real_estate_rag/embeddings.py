from __future__ import annotations

import hashlib
import math
import re

import numpy as np


class EmbeddingModel:
    def __init__(self, backend: str = "hash", model_name: str = "BAAI/bge-small-zh-v1.5", fallback_dimensions: int = 384) -> None:
        self.backend = backend
        self.model_name = model_name
        self.fallback_dimensions = fallback_dimensions
        self._model = None
        self.using_hash_backend = backend != "sentence-transformers"
        if backend == "sentence-transformers":
            try:
                from sentence_transformers import SentenceTransformer

                self._model = SentenceTransformer(model_name)
                self.using_hash_backend = False
            except Exception:
                self.using_hash_backend = True

    def encode(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.fallback_dimensions), dtype=np.float32)
        if self._model is not None:
            vectors = self._model.encode(texts, normalize_embeddings=True)
            return np.asarray(vectors, dtype=np.float32)
        return np.vstack([self._hash_embed(text) for text in texts]).astype(np.float32)

    def _hash_embed(self, text: str) -> np.ndarray:
        vector = np.zeros(self.fallback_dimensions, dtype=np.float32)
        tokens = re.findall(r"[\w\u4e00-\u9fff]+", text.lower())
        for token in tokens:
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            index = int.from_bytes(digest[:4], "little") % self.fallback_dimensions
            sign = 1.0 if digest[4] % 2 == 0 else -1.0
            vector[index] += sign
        norm = math.sqrt(float(np.dot(vector, vector)))
        if norm:
            vector /= norm
        return vector
