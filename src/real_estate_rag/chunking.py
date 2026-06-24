from __future__ import annotations

from dataclasses import dataclass
import re


@dataclass(frozen=True)
class KnowledgeChunk:
    source: str
    content: str
    chunk_id: str
    summary: str = ""


def split_text(source: str, text: str, max_chars: int = 700, overlap: int = 80) -> list[KnowledgeChunk]:
    normalized = re.sub(r"\r\n?", "\n", text).strip()
    if not normalized:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", normalized) if p.strip()]
    chunks: list[str] = []
    current = ""

    for paragraph in paragraphs:
        if len(paragraph) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            chunks.extend(_window_text(paragraph, max_chars=max_chars, overlap=overlap))
            continue

        candidate = f"{current}\n\n{paragraph}".strip() if current else paragraph
        if len(candidate) <= max_chars:
            current = candidate
        else:
            chunks.append(current.strip())
            current = paragraph

    if current:
        chunks.append(current.strip())

    return [
        KnowledgeChunk(
            source=source,
            content=chunk,
            chunk_id=f"{source}#{index}",
            summary=chunk[:120].replace("\n", " "),
        )
        for index, chunk in enumerate(chunks, start=1)
    ]


def _window_text(text: str, max_chars: int, overlap: int) -> list[str]:
    if len(text) <= max_chars:
        return [text]
    windows: list[str] = []
    start = 0
    step = max(1, max_chars - overlap)
    while start < len(text):
        windows.append(text[start : start + max_chars].strip())
        start += step
    return [window for window in windows if window]
