from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator

from .auth_utils import hash_password
from .config import get_settings

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','sales','customer')), password_hash TEXT NOT NULL DEFAULT '', is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS properties (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, city TEXT NOT NULL, district TEXT NOT NULL, address TEXT NOT NULL, average_price INTEGER NOT NULL, status TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS units (id INTEGER PRIMARY KEY AUTOINCREMENT, property_id INTEGER NOT NULL REFERENCES properties(id), building TEXT NOT NULL, room_no TEXT NOT NULL, layout TEXT NOT NULL, area_sqm REAL NOT NULL, total_price_wan REAL NOT NULL, status TEXT NOT NULL CHECK(status IN ('available','reserved','sold')), highlights TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL, budget_min_wan REAL, budget_max_wan REAL, preferred_area TEXT NOT NULL DEFAULT '', intent_level TEXT NOT NULL CHECK(intent_level IN ('low','medium','high')), assigned_sales_id INTEGER REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('new','following','visited','closed','lost')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS followups (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id INTEGER NOT NULL REFERENCES leads(id), sales_id INTEGER NOT NULL REFERENCES users(id), method TEXT NOT NULL, content TEXT NOT NULL, next_action TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER REFERENCES users(id), sales_id INTEGER REFERENCES users(id), title TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL REFERENCES conversations(id), role TEXT NOT NULL CHECK(role IN ('user','assistant','system')), content TEXT NOT NULL, sources_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS knowledge_files (id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, original_filename TEXT NOT NULL, content_type TEXT NOT NULL DEFAULT '', file_size INTEGER NOT NULL, storage_path TEXT NOT NULL, uploaded_by INTEGER REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('uploaded','processing','indexed','failed')), chunk_count INTEGER NOT NULL DEFAULT 0, vector_store_dir TEXT NOT NULL DEFAULT '.vector_store', error_message TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
"""

PROPERTY_SEED_SQL = """
INSERT OR IGNORE INTO properties (id, name, city, district, address, average_price, status, tags, description) VALUES (1,'奥瑞天境','上海','核心区','奥瑞天境项目销售中心',68000,'在售','高端改善,核心资产,统一房源池','系统当前只维护奥瑞天境一个楼盘，所有上传文件必须是该项目的房源相关信息。');
INSERT OR IGNORE INTO units (id, property_id, building, room_no, layout, area_sqm, total_price_wan, status, highlights) VALUES (1,1,'1栋','1201','三房两厅',128,870,'available','南向景观，适合改善客户'),(2,1,'2栋','1802','四房两厅',168,1180,'available','南北通透，核心楼层'),(3,1,'3栋','1601','四房两厅',188,1320,'reserved','高楼层景观视野');
INSERT OR IGNORE INTO leads (id, customer_name, phone, budget_min_wan, budget_max_wan, preferred_area, intent_level, assigned_sales_id, status) VALUES (1,'李先生','13800000001',250,320,'未来科技城','high',2,'following'),(2,'王女士','13800000002',450,650,'滨江','medium',2,'new');
INSERT OR IGNORE INTO followups (id, lead_id, sales_id, method, content, next_action) VALUES (1,1,2,'电话','客户关注总价 300 万以内三房，已推荐奥瑞天境 1栋1201。','周末邀约看房');
"""

DEMO_USERS = [
    (1, "admin", "系统管理员", "admin", "admin123"),
    (2, "sales_chen", "陈顾问", "sales", "sales123"),
    (3, "customer_li", "李先生", "customer", "customer123"),
]


def connect(db_path: Path | None = None) -> sqlite3.Connection:
    path = db_path or get_settings().database_path
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    connection = connect(db_path)
    try:
        yield connection
        connection.commit()
    finally:
        connection.close()


def migrate_user_table(connection: sqlite3.Connection) -> None:
    columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)").fetchall()}
    if "password_hash" not in columns:
        connection.execute("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''")
    if "is_active" not in columns:
        connection.execute("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1")
    if "updated_at" not in columns:
        connection.execute("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''")
        connection.execute("UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE updated_at = ''")


def seed_database(connection: sqlite3.Connection) -> None:
    for user_id, username, display_name, role, password in DEMO_USERS:
        password_hash = hash_password(password, username)
        connection.execute(
            """
            INSERT OR IGNORE INTO users (id, username, display_name, role, password_hash, is_active)
            VALUES (?, ?, ?, ?, ?, 1)
            """,
            (user_id, username, display_name, role, password_hash),
        )
        connection.execute(
            """
            UPDATE users
            SET display_name = ?,
                role = ?,
                password_hash = CASE WHEN password_hash = '' THEN ? ELSE password_hash END,
                is_active = 1,
                updated_at = CURRENT_TIMESTAMP
            WHERE username = ?
            """,
            (display_name, role, password_hash, username),
        )
    connection.executescript(PROPERTY_SEED_SQL)
    repair_seed_text(connection)


def repair_seed_text(connection: sqlite3.Connection) -> None:
    connection.execute("UPDATE properties SET name = '奥瑞天境', city = '上海', district = '核心区', address = '奥瑞天境项目销售中心', average_price = 68000, status = '在售', tags = '高端改善,核心资产,统一房源池', description = '系统当前只维护奥瑞天境一个楼盘，所有上传文件必须是该项目的房源相关信息。' WHERE id = 1")
    connection.execute("UPDATE units SET property_id = 1, building = '1栋', layout = '三房两厅', area_sqm = 128, total_price_wan = 870, highlights = '南向景观，适合改善客户' WHERE id = 1")
    connection.execute("UPDATE units SET property_id = 1, building = '2栋', layout = '四房两厅', area_sqm = 168, total_price_wan = 1180, highlights = '南北通透，核心楼层' WHERE id = 2")
    connection.execute("UPDATE units SET property_id = 1, building = '3栋', layout = '四房两厅', area_sqm = 188, total_price_wan = 1320, highlights = '高楼层景观视野' WHERE id = 3")
    connection.execute("UPDATE leads SET customer_name = '李先生', preferred_area = '未来科技城' WHERE id = 1")
    connection.execute("UPDATE leads SET customer_name = '王女士', preferred_area = '滨江' WHERE id = 2")
    connection.execute("UPDATE followups SET method = '电话', content = '客户关注总价 300 万以内三房，已推荐奥瑞天境 1栋1201。', next_action = '周末邀约看房' WHERE id = 1")


def init_db(db_path: Path | None = None, seed: bool = True) -> None:
    with get_connection(db_path) as connection:
        connection.executescript(SCHEMA)
        migrate_user_table(connection)
        if seed:
            seed_database(connection)


def row_to_dict(row: sqlite3.Row) -> dict:
    return {key: row[key] for key in row.keys()}
