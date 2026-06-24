from pathlib import Path

from real_estate_rag.chunking import KnowledgeChunk
from real_estate_rag.embeddings import EmbeddingModel
from real_estate_rag.rag import RealEstateRAG
from real_estate_rag.vector_store import JsonVectorStore


class TrackingLLM:
    def __init__(self, answer: str) -> None:
        self.answer = answer
        self.called = False

    def chat(self, system_prompt: str, user_prompt: str) -> str:
        self.called = True
        return self.answer


def test_rag_refuses_without_sufficient_evidence(tmp_path: Path):
    llm = TrackingLLM("不应该调用")
    rag = RealEstateRAG(
        store=JsonVectorStore(tmp_path),
        embedder=EmbeddingModel("hash"),
        llm=llm,
        top_k=1,
        min_retrieval_score=2.0,
    )
    rag.ingest([
        KnowledgeChunk(source="楼盘介绍.md", content="项目有三房户型。", chunk_id="doc-1")
    ])

    result = rag.answer("附近有没有三甲医院？")

    assert result.refused is True
    assert "当前资料未覆盖" in result.answer
    assert llm.called is False


def test_rag_falls_back_when_answer_has_no_source(tmp_path: Path):
    llm = TrackingLLM("这个项目非常适合购买。")
    rag = RealEstateRAG(
        store=JsonVectorStore(tmp_path),
        embedder=EmbeddingModel("hash"),
        llm=llm,
        top_k=1,
        min_retrieval_score=-1.0,
    )
    rag.ingest([
        KnowledgeChunk(source="房源表.csv row 1", content="总价: 286万；户型: 三房两厅", chunk_id="row-1")
    ])

    result = rag.answer("总价300万以内有什么推荐？")

    assert result.refused is True
    assert "当前资料未覆盖" in result.answer
    assert result.validation_status == "回答缺少来源标注"
