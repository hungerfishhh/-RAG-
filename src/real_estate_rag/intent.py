from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Intent:
    name: str
    confidence: float
    slots: dict[str, str] = field(default_factory=dict)


INTENT_LABELS = {
    "budget_recommendation": "预算选房",
    "unit_recommendation": "户型推荐",
    "location_facilities": "区位配套",
    "policy_discount": "优惠政策",
    "risk_or_contract": "风险合同",
    "general_consultation": "综合咨询",
}

_KEYWORDS = {
    "budget_recommendation": ["预算", "总价", "单价", "多少钱", "价格", "万以内", "首付"],
    "unit_recommendation": ["户型", "面积", "几房", "三房", "四房", "刚需", "改善"],
    "location_facilities": ["地铁", "学校", "商业", "医院", "配套", "交通", "距离", "公园"],
    "policy_discount": ["优惠", "折扣", "政策", "补贴", "活动", "认购", "贷款"],
    "risk_or_contract": ["合同", "交付", "风险", "产权", "学区", "承诺", "备案"],
}


def classify_intent(question: str) -> Intent:
    text = question.strip().lower()
    if not text:
        return Intent("general_consultation", 0.0)

    scores: dict[str, int] = {}
    for intent, keywords in _KEYWORDS.items():
        scores[intent] = sum(1 for keyword in keywords if keyword.lower() in text)

    best_name, best_score = max(scores.items(), key=lambda item: item[1])
    if best_score == 0:
        return Intent("general_consultation", 0.35)

    confidence = min(0.95, 0.45 + best_score * 0.18)
    return Intent(best_name, confidence, slots=_extract_slots(question))


def _extract_slots(question: str) -> dict[str, str]:
    slots: dict[str, str] = {}
    for marker in ["万以内", "万元以内"]:
        if marker in question:
            prefix = question.split(marker, 1)[0]
            digits = "".join(ch for ch in prefix if ch.isdigit())
            if digits:
                slots["budget_max_wan"] = digits
                break
    for unit in ["三房", "四房", "两房", "一房"]:
        if unit in question:
            slots["unit_type"] = unit
            break
    return slots
