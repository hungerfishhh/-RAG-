from __future__ import annotations

from dataclasses import dataclass

from .chunking import KnowledgeChunk


@dataclass(frozen=True)
class Evidence:
    chunk: KnowledgeChunk
    score: float

    @property
    def source(self) -> str:
        return self.chunk.source

    @property
    def content(self) -> str:
        return self.chunk.content

    @property
    def summary(self) -> str:
        return self.chunk.summary


def has_sufficient_evidence(evidence: list[Evidence], min_score: float) -> bool:
    return bool(evidence) and evidence[0].score >= min_score


def validate_answer(answer: str, evidence: list[Evidence]) -> tuple[bool, str]:
    stripped = answer.strip()
    if not stripped:
        return False, "模型返回空回答"
    if not evidence and "当前资料未覆盖" not in stripped:
        return False, "无证据时回答未拒答"
    if evidence and "来源" not in stripped and "当前资料未覆盖" not in stripped:
        return False, "回答缺少来源标注"
    return True, "ok"


def refusal_message(question: str) -> str:
    return (
        "当前资料未覆盖这个问题，暂时不能给出确定回答。"
        "建议先补充对应的楼盘资料、价格表、优惠政策或配套说明后再查询。"
        f"\n\n你的问题：{question}"
    )
