from pathlib import Path

from real_estate_rag.chunking import KnowledgeChunk
from real_estate_rag.embeddings import EmbeddingModel
from real_estate_rag.rag import RealEstateRAG
from real_estate_rag.vector_store import JsonVectorStore


class FakeLLM:
    def chat(self, system_prompt: str, user_prompt: str) -> str:
        assert "当前资料未覆盖" in system_prompt
        assert "总价: 286万" in user_prompt
        return "推荐 1栋1201，总价 286万，适合刚需客户。[来源 1]"


def test_rag_answers_with_retrieved_context(tmp_path: Path):
    rag = RealEstateRAG(
        store=JsonVectorStore(tmp_path),
        embedder=EmbeddingModel("hash"),
        llm=FakeLLM(),
        top_k=1,
        min_retrieval_score=-1.0,
    )
    rag.ingest([
        KnowledgeChunk(
            source="房源表.csv row 1",
            content="楼栋: 1栋；房号: 1201；户型: 三房两厅；总价: 286万；卖点: 适合刚需",
            chunk_id="row-1",
        )
    ])

    result = rag.answer("总价300万以内有什么推荐？")

    assert "286万" in result.answer
    assert result.sources[0].source == "房源表.csv row 1"
