import sys
import types

import numpy as np
import pytest

from real_estate_rag.embeddings import EmbeddingModel


def test_hash_embedding_backend_remains_available():
    embedder = EmbeddingModel("hash")

    vectors = embedder.encode(["奥瑞天境 三房"])

    assert embedder.using_hash_backend is True
    assert embedder.active_backend == "hash"
    assert vectors.shape == (1, 384)


def test_dashscope_embedding_backend_uses_langchain_wrapper(monkeypatch):
    class FakeDashScopeEmbeddings:
        def __init__(self, model: str, dashscope_api_key: str) -> None:
            self.model = model
            self.dashscope_api_key = dashscope_api_key

        def embed_documents(self, texts: list[str]) -> list[list[float]]:
            assert texts == ["奥瑞天境"]
            return [[3.0, 4.0]]

    fake_embeddings_module = types.ModuleType("langchain_community.embeddings")
    fake_embeddings_module.DashScopeEmbeddings = FakeDashScopeEmbeddings
    fake_langchain_module = types.ModuleType("langchain_community")
    monkeypatch.setitem(sys.modules, "langchain_community", fake_langchain_module)
    monkeypatch.setitem(sys.modules, "langchain_community.embeddings", fake_embeddings_module)
    monkeypatch.setenv("DASHSCOPE_API_KEY", "test-key")

    embedder = EmbeddingModel("dashscope", "text-embedding-v4")
    vectors = embedder.encode(["奥瑞天境"])

    assert embedder.using_hash_backend is False
    assert embedder.active_backend == "dashscope"
    assert np.allclose(vectors, np.asarray([[0.6, 0.8]], dtype=np.float32))


def test_dashscope_embedding_backend_requires_api_key(monkeypatch):
    monkeypatch.delenv("DASHSCOPE_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="DASHSCOPE_API_KEY"):
        EmbeddingModel("dashscope")


def test_unknown_embedding_backend_is_rejected():
    with pytest.raises(ValueError, match="EMBEDDING_BACKEND"):
        EmbeddingModel("unknown")