from pathlib import Path

import pytest
from fastapi import HTTPException

from backend.app.database import get_connection, init_db
from backend.app.services import authenticate_user, create_user, reset_user_password, update_user


def configure_settings(tmp_path: Path, monkeypatch):
    from backend.app import config as config_module
    from backend.app import database as database_module
    from backend.app import services as services_module

    settings = config_module.Settings()
    settings.database_path = tmp_path / "system.db"
    settings.upload_dir = tmp_path / "uploads"
    settings.vector_store_dir = tmp_path / "vectors"
    monkeypatch.setattr(config_module, "get_settings", lambda: settings)
    monkeypatch.setattr(database_module, "get_settings", lambda: settings)
    monkeypatch.setattr(services_module, "get_settings", lambda: settings)
    init_db(settings.database_path, seed=True)
    return settings


def test_seeded_demo_users_login_with_password(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)

    user = authenticate_user("admin", "admin123")

    assert user is not None
    assert user["role"] == "admin"
    assert "password_hash" not in user


def test_invalid_password_is_rejected(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)

    assert authenticate_user("admin", "wrong-password") is None


def test_disabled_user_cannot_login(tmp_path: Path, monkeypatch):
    settings = configure_settings(tmp_path, monkeypatch)
    update_user(2, "???", "sales", False)

    with pytest.raises(HTTPException) as exc:
        authenticate_user("sales_chen", "sales123")

    assert exc.value.status_code == 403


def test_admin_user_management_can_create_update_and_reset_password(tmp_path: Path, monkeypatch):
    settings = configure_settings(tmp_path, monkeypatch)

    created = create_user("sales_wu", "???", "sales", "start123", True)
    updated = update_user(created["id"], "???", "admin", True)
    reset_user_password(created["id"], "newpass123")

    assert updated["display_name"] == "???"
    assert updated["role"] == "admin"
    assert authenticate_user("sales_wu", "start123") is None
    assert authenticate_user("sales_wu", "newpass123") is not None

    with get_connection(settings.database_path) as connection:
        row = connection.execute("SELECT password_hash, is_active FROM users WHERE username = 'sales_wu'").fetchone()
    assert row["password_hash"].startswith("pbkdf2_sha256$")
    assert row["is_active"] == 1


def test_legacy_user_table_is_migrated(tmp_path: Path):
    db_path = tmp_path / "legacy.db"
    with get_connection(db_path) as connection:
        connection.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin','sales','customer')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute("INSERT INTO users (id, username, display_name, role) VALUES (1, 'admin', '?????', 'admin')")

    init_db(db_path, seed=True)

    with get_connection(db_path) as connection:
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)").fetchall()}
        admin = connection.execute("SELECT password_hash, is_active, updated_at FROM users WHERE username = 'admin'").fetchone()

    assert {"password_hash", "is_active", "updated_at"}.issubset(columns)
    assert admin["password_hash"].startswith("pbkdf2_sha256$")
    assert admin["is_active"] == 1
