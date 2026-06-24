from real_estate_rag.documents import table_rows_to_chunks


def test_table_rows_become_searchable_chunks():
    chunks = table_rows_to_chunks(
        "房源表.csv",
        [
            {"楼栋": "1栋", "户型": "三房两厅", "总价": "286万", "空字段": ""},
            {"楼栋": "2栋", "户型": "四房两厅", "总价": None},
        ],
    )

    assert len(chunks) == 2
    assert chunks[0].source == "房源表.csv row 1"
    assert "楼栋: 1栋" in chunks[0].content
    assert "总价: 286万" in chunks[0].content
    assert "空字段" not in chunks[0].content
