from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator

from .config import get_settings

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','sales','customer')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS properties (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, city TEXT NOT NULL, district TEXT NOT NULL, address TEXT NOT NULL, average_price INTEGER NOT NULL, status TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS units (id INTEGER PRIMARY KEY AUTOINCREMENT, property_id INTEGER NOT NULL REFERENCES properties(id), building TEXT NOT NULL, room_no TEXT NOT NULL, layout TEXT NOT NULL, area_sqm REAL NOT NULL, total_price_wan REAL NOT NULL, status TEXT NOT NULL CHECK(status IN ('available','reserved','sold')), highlights TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, phone TEXT NOT NULL, budget_min_wan REAL, budget_max_wan REAL, preferred_area TEXT NOT NULL DEFAULT '', intent_level TEXT NOT NULL CHECK(intent_level IN ('low','medium','high')), assigned_sales_id INTEGER REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('new','following','visited','closed','lost')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS followups (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id INTEGER NOT NULL REFERENCES leads(id), sales_id INTEGER NOT NULL REFERENCES users(id), method TEXT NOT NULL, content TEXT NOT NULL, next_action TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER REFERENCES users(id), sales_id INTEGER REFERENCES users(id), title TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL REFERENCES conversations(id), role TEXT NOT NULL CHECK(role IN ('user','assistant','system')), content TEXT NOT NULL, sources_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS knowledge_files (id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, original_filename TEXT NOT NULL, content_type TEXT NOT NULL DEFAULT '', file_size INTEGER NOT NULL, storage_path TEXT NOT NULL, uploaded_by INTEGER REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('uploaded','processing','indexed','failed')), chunk_count INTEGER NOT NULL DEFAULT 0, vector_store_dir TEXT NOT NULL DEFAULT '.vector_store', error_message TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
"""

SEED_SQL = """
INSERT OR IGNORE INTO users (id, username, display_name, role) VALUES (1,'admin','系统管理员','admin'),(2,'sales_chen','陈顾问','sales'),(3,'customer_li','李先生','customer');
INSERT OR IGNORE INTO properties (id, name, city, district, address, average_price, status, tags, description) VALUES (1,'星河湾花园','杭州','未来科技城','星河路 88 号',32000,'在售','地铁,刚需,改善','主力 89 平三房和 115 平四房，适合刚需与改善客户。'),(2,'云澜公馆','杭州','滨江','滨盛路 199 号',45500,'待开盘','江景,改善,科技园','面向改善客户的滨江项目，周边产业和商业成熟。');
INSERT OR IGNORE INTO units (id, property_id, building, room_no, layout, area_sqm, total_price_wan, status, highlights) VALUES (1,1,'1栋','1201','三房两厅',89,286,'available','总价低，适合刚需'),(2,1,'2栋','1802','四房两厅',115,398,'available','南北通透，改善户型'),(3,2,'3栋','1601','四房两厅',128,582,'reserved','高楼层江景');
INSERT OR IGNORE INTO leads (id, customer_name, phone, budget_min_wan, budget_max_wan, preferred_area, intent_level, assigned_sales_id, status) VALUES (1,'李先生','13800000001',250,320,'未来科技城','high',2,'following'),(2,'王女士','13800000002',450,650,'滨江','medium',2,'new');
INSERT OR IGNORE INTO followups (id, lead_id, sales_id, method, content, next_action) VALUES (1,1,2,'电话','客户关注总价 300 万以内三房，已推荐星河湾 1栋1201。','周末邀约看房');
"""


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


def init_db(db_path: Path | None = None, seed: bool = True) -> None:
    with get_connection(db_path) as connection:
        connection.executescript(SCHEMA)
        if seed:
            connection.executescript(SEED_SQL)


def row_to_dict(row: sqlite3.Row) -> dict:
    return {key: row[key] for key in row.keys()}
