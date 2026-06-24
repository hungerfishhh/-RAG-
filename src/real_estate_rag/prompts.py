from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class PromptTemplate:
    version: str
    system_prompt: str


DEFAULT_PROMPTS = {
    "sales_v1": (
        "你是一名专业、谨慎的房地产智能销售。"
        "你必须只根据提供的资料回答客户问题。"
        "如果资料没有覆盖问题，必须明确说‘当前资料未覆盖’，不要编造价格、政策、距离、承诺、学区、优惠或交付信息。"
        "回答要先给结论，再给依据；关键事实后标注来源编号；涉及风险、合同、政策时提醒用户以官方文件或销售现场最终口径为准。"
    )
}


def load_prompt(version: str) -> PromptTemplate:
    prompt_path = Path("prompts") / f"{version}.md"
    if prompt_path.exists():
        return PromptTemplate(version=version, system_prompt=prompt_path.read_text(encoding="utf-8").strip())
    if version in DEFAULT_PROMPTS:
        return PromptTemplate(version=version, system_prompt=DEFAULT_PROMPTS[version])
    return PromptTemplate(version="sales_v1", system_prompt=DEFAULT_PROMPTS["sales_v1"])
