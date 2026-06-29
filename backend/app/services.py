from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

from .auth_utils import hash_password, verify_password
from .config import get_settings
from .database import get_connection, init_db, row_to_dict

USER_COLUMNS = "id, username, display_name, role, is_active, created_at, updated_at"


def ensure_ready() -> None:
    settings = get_settings()
    init_db(settings.database_path, seed=True)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)


def list_rows(table: str) -> list[dict]:
    allowed = {"users", "properties", "units", "leads", "knowledge_files", "followups"}
    if table not in allowed:
        raise ValueError(f"Unsupported table: {table}")
    columns = USER_COLUMNS if table == "users" else "*"
    with get_connection() as connection:
        if table == "properties":
            rows = connection.execute("SELECT * FROM properties WHERE id = 1 ORDER BY id DESC").fetchall()
            return [row_to_dict(row) for row in rows]
        if table == "units":
            rows = connection.execute("SELECT * FROM units WHERE property_id = 1 ORDER BY id DESC").fetchall()
            return [row_to_dict(row) for row in rows]
        rows = connection.execute(f"SELECT {columns} FROM {table} ORDER BY id DESC").fetchall()
        return [row_to_dict(row) for row in rows]


def get_user_by_username(username: str) -> dict | None:
    with get_connection() as connection:
        row = connection.execute(f"SELECT {USER_COLUMNS} FROM users WHERE username = ?", (username,)).fetchone()
        return row_to_dict(row) if row else None


def authenticate_user(username: str, password: str) -> dict | None:
    with get_connection() as connection:
        row = connection.execute(
            f"SELECT {USER_COLUMNS}, password_hash FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    if not row:
        return None
    user = row_to_dict(row)
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="User is disabled")
    if not verify_password(password, user["username"], user["password_hash"]):
        return None
    user.pop("password_hash", None)
    return user


def create_user(username: str, display_name: str, role: str, password: str, is_active: bool = True) -> dict:
    with get_connection() as connection:
        try:
            cursor = connection.execute(
                """
                INSERT INTO users (username, display_name, role, password_hash, is_active)
                VALUES (?, ?, ?, ?, ?)
                """,
                (username, display_name, role, hash_password(password, username), int(is_active)),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(status_code=409, detail="Username already exists") from exc
        row = connection.execute(f"SELECT {USER_COLUMNS} FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return row_to_dict(row)


def update_user(user_id: int, display_name: str, role: str, is_active: bool) -> dict:
    with get_connection() as connection:
        row = connection.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        connection.execute(
            """
            UPDATE users
            SET display_name = ?, role = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (display_name, role, int(is_active), user_id),
        )
        refreshed = connection.execute(f"SELECT {USER_COLUMNS} FROM users WHERE id = ?", (user_id,)).fetchone()
        return row_to_dict(refreshed)


def reset_user_password(user_id: int, password: str) -> dict:
    with get_connection() as connection:
        row = connection.execute("SELECT username FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        connection.execute(
            "UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (hash_password(password, row["username"]), user_id),
        )
        refreshed = connection.execute(f"SELECT {USER_COLUMNS} FROM users WHERE id = ?", (user_id,)).fetchone()
        return row_to_dict(refreshed)


def delete_user(user_id: int, current_user_id: int) -> None:
    if user_id == current_user_id:
        raise HTTPException(status_code=400, detail="Cannot delete current user")
    with get_connection() as connection:
        row = connection.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        connection.execute("DELETE FROM users WHERE id = ?", (user_id,))


def dashboard_stats() -> dict:
    with get_connection() as connection:
        return {
            "property_count": 1,
            "available_unit_count": connection.execute("SELECT COUNT(*) FROM units WHERE property_id = 1 AND status = 'available'").fetchone()[0],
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


def list_leads_for_user(current_user: dict) -> list[dict]:
    with get_connection() as connection:
        if current_user["role"] == "admin":
            rows = connection.execute("SELECT * FROM leads ORDER BY id DESC").fetchall()
        else:
            rows = connection.execute(
                "SELECT * FROM leads WHERE assigned_sales_id = ? ORDER BY id DESC",
                (current_user["id"],),
            ).fetchall()
        return [row_to_dict(row) for row in rows]


def create_lead(payload: dict, current_user: dict) -> dict:
    assigned_sales_id = payload.get("assigned_sales_id")
    if current_user["role"] == "sales":
        assigned_sales_id = current_user["id"]
    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO leads
              (customer_name, phone, budget_min_wan, budget_max_wan, preferred_area, intent_level, assigned_sales_id, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["customer_name"],
                payload["phone"],
                payload.get("budget_min_wan"),
                payload.get("budget_max_wan"),
                payload.get("preferred_area", ""),
                payload.get("intent_level", "medium"),
                assigned_sales_id,
                payload.get("status", "new"),
            ),
        )
        row = connection.execute("SELECT * FROM leads WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return row_to_dict(row)



def create_customer_inquiry(payload: dict, current_user: dict) -> dict:
    inquiry = {
        "customer_name": payload["customer_name"],
        "phone": payload["phone"],
        "budget_min_wan": payload.get("budget_min_wan"),
        "budget_max_wan": payload.get("budget_max_wan"),
        "preferred_area": payload.get("preferred_area", ""),
        "intent_level": payload.get("intent_level", "medium"),
        "assigned_sales_id": None,
        "status": "new",
    }
    return create_lead(inquiry, current_user)

def update_lead(lead_id: int, payload: dict, current_user: dict) -> dict:
    with get_connection() as connection:
        row = connection.execute("SELECT * FROM leads WHERE id = ?", (lead_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Lead not found")
        lead = row_to_dict(row)
        if current_user["role"] == "sales" and lead["assigned_sales_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Permission denied")
        assigned_sales_id = payload.get("assigned_sales_id")
        if current_user["role"] == "sales":
            assigned_sales_id = current_user["id"]
        connection.execute(
            """
            UPDATE leads
            SET customer_name = ?, phone = ?, budget_min_wan = ?, budget_max_wan = ?,
                preferred_area = ?, intent_level = ?, assigned_sales_id = ?, status = ?
            WHERE id = ?
            """,
            (
                payload["customer_name"],
                payload["phone"],
                payload.get("budget_min_wan"),
                payload.get("budget_max_wan"),
                payload.get("preferred_area", ""),
                payload["intent_level"],
                assigned_sales_id,
                payload["status"],
                lead_id,
            ),
        )
        refreshed = connection.execute("SELECT * FROM leads WHERE id = ?", (lead_id,)).fetchone()
        return row_to_dict(refreshed)


def list_followups_for_user(current_user: dict, lead_id: int | None = None) -> list[dict]:
    params: list[int] = []
    where = []
    if lead_id is not None:
        where.append("followups.lead_id = ?")
        params.append(lead_id)
    if current_user["role"] == "sales":
        where.append("leads.assigned_sales_id = ?")
        params.append(current_user["id"])
    where_sql = f"WHERE {' AND '.join(where)}" if where else ""
    with get_connection() as connection:
        rows = connection.execute(
            f"""
            SELECT followups.*
            FROM followups
            JOIN leads ON leads.id = followups.lead_id
            {where_sql}
            ORDER BY followups.id DESC
            """,
            tuple(params),
        ).fetchall()
        return [row_to_dict(row) for row in rows]


def create_followup(payload: dict, current_user: dict) -> dict:
    with get_connection() as connection:
        lead = connection.execute("SELECT * FROM leads WHERE id = ?", (payload["lead_id"],)).fetchone()
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")
        lead_data = row_to_dict(lead)
        if current_user["role"] == "sales" and lead_data["assigned_sales_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Permission denied")
        sales_id = current_user["id"] if current_user["role"] == "sales" else (lead_data["assigned_sales_id"] or current_user["id"])
        cursor = connection.execute(
            """
            INSERT INTO followups (lead_id, sales_id, method, content, next_action)
            VALUES (?, ?, ?, ?, ?)
            """,
            (payload["lead_id"], sales_id, payload["method"], payload["content"], payload.get("next_action", "")),
        )
        row = connection.execute("SELECT * FROM followups WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return row_to_dict(row)


def update_followup(followup_id: int, payload: dict, current_user: dict) -> dict:
    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT followups.*, leads.assigned_sales_id
            FROM followups
            JOIN leads ON leads.id = followups.lead_id
            WHERE followups.id = ?
            """,
            (followup_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Followup not found")
        data = row_to_dict(row)
        if current_user["role"] == "sales" and data["assigned_sales_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Permission denied")
        connection.execute(
            "UPDATE followups SET method = ?, content = ?, next_action = ? WHERE id = ?",
            (payload["method"], payload["content"], payload.get("next_action", ""), followup_id),
        )
        refreshed = connection.execute("SELECT * FROM followups WHERE id = ?", (followup_id,)).fetchone()
        return row_to_dict(refreshed)


def delete_followup(followup_id: int, current_user: dict) -> None:
    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT followups.id, leads.assigned_sales_id
            FROM followups
            JOIN leads ON leads.id = followups.lead_id
            WHERE followups.id = ?
            """,
            (followup_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Followup not found")
        data = row_to_dict(row)
        if current_user["role"] == "sales" and data["assigned_sales_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Permission denied")
        connection.execute("DELETE FROM followups WHERE id = ?", (followup_id,))