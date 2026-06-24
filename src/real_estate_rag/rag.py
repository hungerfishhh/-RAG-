from __future__ import annotations

from dataclasses import dataclass
import logging
from pathlib import Path

from .chunking import KnowledgeChunk
from .config import AppConfig
from .embeddings import EmbeddingModel
from .guardrails import Evidence, has_sufficient_evidence, refusal_message, validate_answer
from .intent import Intent, INTENT_LABELS, classify_intent
from .llm import DeepSeekClient
from .prompts import load_prompt
from .vector_store import JsonVectorStore

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AnswerResult:
    answer: str
    sources: list[KnowledgeChunk]
    intent: Intent
    prompt_version: str
    validation_status: str
    retrieval_scores: list[float]
    refused: bool = False


class RealEstateRAG:
    def __init__(
        self,
        store: JsonVectorStore,
        embedder: EmbeddingModel,
        llm: DeepSeekClient,
        top_k: int = 5,
        min_retrieval_score: float = 0.08,
        prompt_version: str = "sales_v1",
        max_context_chars: int = 3500,
    ) -> None:
        self.store = store
        self.embedder = embedder
        self.llm = llm
        self.top_k = top_k
        self.min_retrieval_score = min_retrieval_score
        self.prompt_version = prompt_version
        self.max_context_chars = max_context_chars

    @classmethod
    def from_config(cls, config: AppConfig) -> "RealEstateRAG":
        return cls(
            store=JsonVectorStore(directory=Path(config.vector_store_dir)),
            embedder=EmbeddingModel(config.embedding_backend, config.embedding_model),
            llm=DeepSeekClient(config),
            top_k=config.top_k,
            min_retrieval_score=config.min_retrieval_score,
            prompt_version=config.prompt_version,
            max_context_chars=config.max_context_chars,
        )

    def reset(self) -> None:
        logger.info("knowledge_base_reset")
        self.store.reset()

    def ingest(self, chunks: list[KnowledgeChunk]) -> None:
        if not chunks:
            logger.info("ingest_skipped_empty_chunks")
            return
        vectors = self.embedder.encode([chunk.content for chunk in chunks])
        self.store.add(chunks, vectors)
        logger.info("ingested_chunks count=%s", len(chunks))

    def retrieve(self, question: str) -> list[KnowledgeChunk]:
        return [item.chunk for item in self.retrieve_evidence(question)]

    def retrieve_evidence(self, question: str) -> list[Evidence]:
        query_vector = self.embedder.encode([question])[0]
        evidence = self.store.search_with_scores(query_vector, self.top_k)
        logger.info("retrieved_evidence count=%s top_score=%s", len(evidence), evidence[0].score if evidence else None)
        return evidence

    def answer(self, question: str) -> AnswerResult:
        intent = classify_intent(question)
        evidence = self.retrieve_evidence(question)
        scores = [item.score for item in evidence]

        if not has_sufficient_evidence(evidence, self.min_retrieval_score):
            logger.info("answer_refused reason=insufficient_evidence intent=%s scores=%s", intent.name, scores)
            return AnswerResult(
                answer=refusal_message(question),
                sources=[],
                intent=intent,
                prompt_version=self.prompt_version,
                validation_status="refused_insufficient_evidence",
                retrieval_scores=scores,
                refused=True,
            )

        prompt = load_prompt(self.prompt_version)
        context = self._build_context(evidence)
        user_prompt = self._build_user_prompt(question, intent, context)
        answer = self.llm.chat(prompt.system_prompt, user_prompt)
        is_valid, validation_status = validate_answer(answer, evidence)
        if not is_valid:
            logger.warning("answer_validation_failed status=%s", validation_status)
            answer = refusal_message(question)
            return AnswerResult(
                answer=answer,
                sources=[item.chunk for item in evidence],
                intent=intent,
                prompt_version=prompt.version,
                validation_status=validation_status,
                retrieval_scores=scores,
                refused=True,
            )

        logger.info("answer_generated intent=%s prompt=%s", intent.name, prompt.version)
        return AnswerResult(
            answer=answer,
            sources=[item.chunk for item in evidence],
            intent=intent,
            prompt_version=prompt.version,
            validation_status=validation_status,
            retrieval_scores=scores,
        )

    def _build_context(self, evidence: list[Evidence]) -> str:
        blocks: list[str] = []
        total = 0
        for idx, item in enumerate(evidence, start=1):
            block = f"[来源 {idx}: {item.source}; score={item.score:.3f}]\n{item.content}"
            if total + len(block) > self.max_context_chars:
                break
            blocks.append(block)
            total += len(block)
        return "\n\n".join(blocks)

    def _build_user_prompt(self, question: str, intent: Intent, context: str) -> str:
        label = INTENT_LABELS.get(intent.name, intent.name)
        return (
            f"识别意图：{label}\n"
            f"意图置信度：{intent.confidence:.2f}\n"
            f"槽位：{intent.slots}\n\n"
            f"已知资料：\n{context}\n\n"
            f"客户问题：{question}\n\n"
            "请按以下格式回答：\n"
            "1. 结论\n"
            "2. 依据，逐条标注来源编号\n"
            "3. 如果资料不足，明确写‘当前资料未覆盖’\n"
        )
