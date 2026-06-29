from pathlib import Path

import pytest
from fastapi import HTTPException

from backend.app.database import init_db
from backend.app.services import (
    create_followup,
    create_lead,
    delete_followup,
    list_followups_for_user,
    list_leads_for_user,
    update_followup,
    update_lead,
    create_customer_inquiry,
)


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


def test_sales_user_only_lists_assigned_leads(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)
    sales = {"id": 2, "role": "sales"}
    admin = {"id": 1, "role": "admin"}

    create_lead(
        {
            "customer_name": "张先生",
            "phone": "13900000000",
            "budget_min_wan": 800,
            "budget_max_wan": 1000,
            "preferred_area": "核心区",
            "intent_level": "high",
            "assigned_sales_id": 1,
            "status": "new",
        },
        sales,
    )

    sales_leads = list_leads_for_user(sales)
    admin_leads = list_leads_for_user(admin)

    assert sales_leads
    assert all(lead["assigned_sales_id"] == 2 for lead in sales_leads)
    assert len(admin_leads) >= len(sales_leads)


def test_sales_can_update_own_lead_and_followup_crud(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)
    sales = {"id": 2, "role": "sales"}
    lead = list_leads_for_user(sales)[0]

    updated = update_lead(
        lead["id"],
        {
            "customer_name": lead["customer_name"],
            "phone": lead["phone"],
            "budget_min_wan": lead["budget_min_wan"],
            "budget_max_wan": lead["budget_max_wan"],
            "preferred_area": lead["preferred_area"],
            "intent_level": "high",
            "assigned_sales_id": 1,
            "status": "visited",
        },
        sales,
    )
    followup = create_followup({"lead_id": lead["id"], "method": "微信", "content": "已发送户型资料", "next_action": "明天确认到访"}, sales)
    edited = update_followup(followup["id"], {"method": "电话", "content": "确认周末看房", "next_action": "准备推荐清单"}, sales)

    assert updated["assigned_sales_id"] == 2
    assert updated["status"] == "visited"
    assert edited["method"] == "电话"
    assert list_followups_for_user(sales, lead["id"])

    delete_followup(followup["id"], sales)

    assert list_followups_for_user(sales, lead["id"]) == []


def test_sales_cannot_touch_unassigned_followup(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)
    admin = {"id": 1, "role": "admin"}
    sales = {"id": 2, "role": "sales"}
    other_lead = create_lead(
        {
            "customer_name": "赵女士",
            "phone": "13700000000",
            "budget_min_wan": 900,
            "budget_max_wan": 1300,
            "preferred_area": "核心区",
            "intent_level": "medium",
            "assigned_sales_id": 1,
            "status": "new",
        },
        admin,
    )
    followup = create_followup({"lead_id": other_lead["id"], "method": "电话", "content": "管理员记录", "next_action": ""}, admin)

    with pytest.raises(HTTPException) as exc:
      update_followup(followup["id"], {"method": "电话", "content": "越权修改", "next_action": ""}, sales)

    assert exc.value.status_code == 403




def test_customer_inquiry_is_created_as_unassigned_new_lead(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)
    customer = {"id": 3, "role": "customer"}

    created = create_customer_inquiry(
        {
            "customer_name": "Customer Li",
            "phone": "13800000003",
            "budget_min_wan": 800,
            "budget_max_wan": 1100,
            "preferred_area": "Interested unit: 1-1201",
            "intent_level": "high",
            "assigned_sales_id": 2,
            "status": "closed",
        },
        customer,
    )

    assert created["assigned_sales_id"] is None
    assert created["status"] == "new"
    assert created["intent_level"] == "high"


def test_customer_cannot_list_sales_leads(tmp_path: Path, monkeypatch):
    configure_settings(tmp_path, monkeypatch)
    customer = {"id": 3, "role": "customer"}

    assert list_leads_for_user(customer) == []
