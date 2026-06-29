from pathlib import Path

from backend.app.database import get_connection, init_db
from backend.app.services import save_knowledge_file, update_knowledge_status


def test_init_db_seeds_core_business_data(tmp_path: Path):
    db_path = tmp_path / "system.db"
    init_db(db_path, seed=True)

    with get_connection(db_path) as connection:
        users = connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        properties = connection.execute("SELECT COUNT(*) FROM properties").fetchone()[0]
        units = connection.execute("SELECT COUNT(*) FROM units").fetchone()[0]
        property_name = connection.execute("SELECT name FROM properties WHERE id = 1").fetchone()["name"]

    assert users == 3
    assert properties == 1
    assert property_name == "奥瑞天境"
    assert units == 3


def test_knowledge_file_table_tracks_indexing_status(tmp_path: Path, monkeypatch):
    from backend.app import config as config_module
    from backend.app import services as services_module
    from backend.app import database as database_module

    settings = config_module.Settings()
    settings.database_path = tmp_path / "system.db"
    settings.upload_dir = tmp_path / "uploads"
    settings.vector_store_dir = tmp_path / "vectors"
    monkeypatch.setattr(config_module, "get_settings", lambda: settings)
    monkeypatch.setattr(services_module, "get_settings", lambda: settings)
    monkeypatch.setattr(database_module, "get_settings", lambda: settings)
    init_db(settings.database_path, seed=True)

    row = save_knowledge_file("楼盘介绍.md", "text/markdown", b"hello", uploaded_by=1)
    update_knowledge_status(row["id"], "indexed", chunk_count=4)

    with get_connection(settings.database_path) as connection:
        saved = connection.execute("SELECT status, chunk_count FROM knowledge_files WHERE id = ?", (row["id"],)).fetchone()

    assert saved["status"] == "indexed"
    assert saved["chunk_count"] == 4

