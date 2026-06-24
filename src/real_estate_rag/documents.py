from __future__ import annotations

from pathlib import Path
from typing import Iterable

from .chunking import KnowledgeChunk, split_text


DOCUMENT_EXTENSIONS = {".txt", ".md", ".pdf", ".docx"}
TABLE_EXTENSIONS = {".csv", ".xlsx", ".xls"}


def load_documents_from_path(path: Path) -> list[KnowledgeChunk]:
    suffix = path.suffix.lower()
    if suffix in DOCUMENT_EXTENSIONS:
        return split_text(path.name, _read_document(path))
    if suffix in TABLE_EXTENSIONS:
        return table_rows_to_chunks(path.name, _read_table_rows(path))
    raise ValueError(f"不支持的文件类型: {suffix}")


def table_rows_to_chunks(source: str, rows: Iterable[dict[str, object]]) -> list[KnowledgeChunk]:
    chunks: list[KnowledgeChunk] = []
    for index, row in enumerate(rows, start=1):
        values = []
        for key, value in row.items():
            if value is None:
                continue
            text = str(value).strip()
            if not text or text.lower() == "nan":
                continue
            values.append(f"{key}: {text}")
        if not values:
            continue
        content = "；".join(values)
        chunks.append(
            KnowledgeChunk(
                source=f"{source} row {index}",
                content=content,
                chunk_id=f"{source}#row-{index}",
                summary=content[:120],
            )
        )
    return chunks


def _read_document(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix in {".txt", ".md"}:
        return path.read_text(encoding="utf-8", errors="ignore")
    if suffix == ".pdf":
        try:
            from pypdf import PdfReader
        except ImportError as exc:
            raise RuntimeError("读取 PDF 需要安装 pypdf。") from exc
        reader = PdfReader(str(path))
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)
    if suffix == ".docx":
        try:
            from docx import Document
        except ImportError as exc:
            raise RuntimeError("读取 Word 需要安装 python-docx。") from exc
        document = Document(str(path))
        return "\n\n".join(paragraph.text for paragraph in document.paragraphs)
    raise ValueError(f"不支持的文档类型: {suffix}")


def _read_table_rows(path: Path) -> list[dict[str, object]]:
    try:
        import pandas as pd
    except ImportError as exc:
        raise RuntimeError("读取 CSV/Excel 需要安装 pandas 和 openpyxl。") from exc

    suffix = path.suffix.lower()
    if suffix == ".csv":
        frame = pd.read_csv(path)
    else:
        frame = pd.read_excel(path)
    return frame.to_dict(orient="records")
