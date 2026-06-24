from real_estate_rag.intent import classify_intent


def test_classify_budget_intent_and_extract_budget():
    intent = classify_intent("总价300万以内有什么推荐？")

    assert intent.name == "budget_recommendation"
    assert intent.slots["budget_max_wan"] == "300"
