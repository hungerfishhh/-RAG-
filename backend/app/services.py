from __future__ import annotations

import json
from pathlib import Path
from uuid import uuid4

from .config import get_settings
from .database import get_connection, init_db, row_to_dict


def ensure_ready() -> None:
    settings = get_settings()
    init_db(settings.database_path, seed=True)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)


def list_rows(table: str) -> list[dict]:
    allowed = {"users", "properties", "units", "leads", "knowledge_files", "followups"}
    if table not in allowed:
        raise ValueError(f"Unsupported table: {table}")
    with get_connection() as connection:
        rows = connection.execute(f"SELECT * FROM {table} ORDER BY id DESC").fetchall()
        return [row_to_dict(row) for row in rows]


def get_user_by_username(username: str) -> dict | None:
    with get_connection() as connection:
        row = connection.execute("SELECT id, username, display_name, role FROM users WHERE username = ?", (username,)).fetchone()
        return row_to_dict(row) if row else None


def dashboard_stats() -> dict:
    with get_connection() as connection:
        return {
            "property_count": connection.execute("SELECT COUNT(*) FROM properties").fetchone()[0],
            "available_unit_count": connection.execute("SELECT COUNT(*) FROM units WHERE status = 'available'").fetchone()[0],
            "lead_count": connection.execute("SELECT COUNT(*) FROM leads").fetchone()[0],
            "knowledge_file_count": connection.execute("SELECT COUNT(*) FROM knowledge_files").fetchone()[0],
            "indexed_file_count": connection.execute("SELECT COUNT(*) FROM knowledge_files WHERE status = 'indexed'").fetchone()[0],
        }


def create_conversation(title: str, customer_id: int | None = None, sales_id: int | None = 2) -> int:
    with get_connection() as connection:
        cursor = connection.execute(
            "INSERT INTO conversations (customer_id, sales_id, title) VALUES (?, ?, ?)",
            (customer_id, sales_id, title[:80]),
        )
        return int(cursor.lastrowid)


def add_message(conversation_id: int, role: str, content: str, sources: list[dict] | None = None) -> None:
    with get_connection() as connection:
        connection.execute(
            "INSERT INTO messages (conversation_id, role, content, sources_json) VALUES (?, ?, ?, ?)",
            (conversation_id, role, content, json.dumps(sources or [], ensure_ascii=False)),
        )


def save_knowledge_file(original_filename: str, content_type: str, content: bytes, uploaded_by: int | None) -> dict:
    settings = get_settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    suffix = Path(original_filename).suffix
    filename = f"{uuid4().hex}{suffix}"
    storage_path = settings.upload_dir / filename
    storage_path.write_bytes(content)
    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO knowledge_files
              (filename, original_filename, content_type, file_size, storage_path, uploaded_by, status, vector_store_dir)
            VALUES (?, ?, ?, ?, ?, ?, 'uploaded', ?)
            """,
            (filename, original_filename, content_type, len(content), str(storage_path), uploaded_by, str(settings.vector_store_dir)),
        )
        file_id = int(cursor.lastrowid)
        row = connection.execute("SELECT * FROM knowledge_files WHERE id = ?", (file_id,)).fetchone()
        return row_to_dict(row)


def update_knowledge_status(file_id: int, status: str, chunk_count: int = 0, error_message: str = "") -> None:
    with get_connection() as connection:
        connection.execute(
            """
            UPDATE knowledge_files
            SET status = ?, chunk_count = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (status, chunk_count, error_message, file_id),
        )
