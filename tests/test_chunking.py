from real_estate_rag.chunking import split_text


def test_split_text_keeps_source_and_content():
    chunks = split_text("楼盘介绍.md", "第一段介绍项目。\n\n第二段介绍配套。", max_chars=10)

    assert len(chunks) >= 2
    assert chunks[0].source == "楼盘介绍.md"
    assert "项目" in chunks[0].content
    assert chunks[0].chunk_id.startswith("楼盘介绍.md#")

