from __future__ import annotations

import hashlib
import math
import os
import re
from typing import Literal

import numpy as np


class EmbeddingModel:
    def __init__(self, backend: str = "dashscope", model_name: str = "text-embedding-v4", fallback_dimensions: int = 384) -> None:
        self.backend = backend
        self.model_name = model_name
        self.fallback_dimensions = fallback_dimensions
        self._model = None
        self.active_backend: Literal["hash", "sentence-transformers", "dashscope"] = "hash"
        self.using_hash_backend = True
        if backend not in {"hash", "sentence-transformers", "dashscope"}:
            raise ValueError("EMBEDDING_BACKEND 只支持 hash、sentence-transformers 或 dashscope。")
        if backend == "sentence-transformers":
            self._load_sentence_transformers(model_name)
        if backend == "dashscope":
            self._load_dashscope(model_name)

    def _load_sentence_transformers(self, model_name: str) -> None:
        try:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(model_name)
            self.active_backend = "sentence-transformers"
            self.using_hash_backend = False
        except ImportError as exc:
            raise RuntimeError(
                "已配置 EMBEDDING_BACKEND=sentence-transformers，但未安装 sentence-transformers。"
                "请先安装 requirements-optional.txt 中的可选依赖，并确认模型下载路径。"
            ) from exc
        except Exception as exc:
            raise RuntimeError(
                f"已配置 EMBEDDING_BACKEND=sentence-transformers，但嵌入模型 {model_name} 加载失败：{exc}"
            ) from exc

    def _load_dashscope(self, model_name: str) -> None:
        dashscope_api_key = os.getenv("DASHSCOPE_API_KEY")
        if not dashscope_api_key:
            raise RuntimeError("已配置 EMBEDDING_BACKEND=dashscope，但缺少 DASHSCOPE_API_KEY。")
        try:
            from langchain_community.embeddings import DashScopeEmbeddings
        except ImportError as exc:
            raise RuntimeError(
                "已配置 EMBEDDING_BACKEND=dashscope，但未安装 langchain-community 和 dashscope。"
                "请安装 requirements.txt 中的依赖后重试。"
            ) from exc
        self._model = DashScopeEmbeddings(
            model=model_name,
            dashscope_api_key=dashscope_api_key,
        )
        self.active_backend = "dashscope"
        self.using_hash_backend = False

    def encode(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.fallback_dimensions), dtype=np.float32)
        if self.active_backend == "sentence-transformers" and self._model is not None:
            vectors = self._model.encode(texts, normalize_embeddings=True)
            return np.asarray(vectors, dtype=np.float32)
        if self.active_backend == "dashscope" and self._model is not None:
            vectors = self._model.embed_documents(texts)
            return _normalize_vectors(np.asarray(vectors, dtype=np.float32))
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


def _normalize_vectors(vectors: np.ndarray) -> np.ndarray:
    if vectors.size == 0:
        return vectors.astype(np.float32)
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return (vectors / norms).astype(np.float32)