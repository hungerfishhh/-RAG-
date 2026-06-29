from __future__ import annotations

from pydantic import BaseModel, Field
from typing import Any, Literal

Role = Literal["admin", "sales", "customer"]

class User(BaseModel):
    id: int
    username: str
    display_name: str
    role: Role
    is_active: bool = True
    created_at: str | None = None
    updated_at: str | None = None

class Property(BaseModel):
    id: int
    name: str
    city: str
    district: str
    address: str
    average_price: int
    status: str
    tags: str
    description: str

class Unit(BaseModel):
    id: int
    property_id: int
    building: str
    room_no: str
    layout: str
    area_sqm: float
    total_price_wan: float
    status: str
    highlights: str

class Lead(BaseModel):
    id: int
    customer_name: str
    phone: str
    budget_min_wan: float | None = None
    budget_max_wan: float | None = None
    preferred_area: str
    intent_level: str
    assigned_sales_id: int | None = None
    status: str

class LeadCreateRequest(BaseModel):
    customer_name: str = Field(min_length=1, max_length=40)
    phone: str = Field(min_length=3, max_length=32)
    budget_min_wan: float | None = None
    budget_max_wan: float | None = None
    preferred_area: str = ""
    intent_level: Literal["low", "medium", "high"] = "medium"
    assigned_sales_id: int | None = None
    status: Literal["new", "following", "visited", "closed", "lost"] = "new"

class CustomerInquiryRequest(BaseModel):
    customer_name: str = Field(min_length=1, max_length=40)
    phone: str = Field(min_length=3, max_length=32)
    budget_min_wan: float | None = None
    budget_max_wan: float | None = None
    preferred_area: str = ""
    intent_level: Literal["low", "medium", "high"] = "medium"

class LeadUpdateRequest(BaseModel):
    customer_name: str = Field(min_length=1, max_length=40)
    phone: str = Field(min_length=3, max_length=32)
    budget_min_wan: float | None = None
    budget_max_wan: float | None = None
    preferred_area: str = ""
    intent_level: Literal["low", "medium", "high"]
    assigned_sales_id: int | None = None
    status: Literal["new", "following", "visited", "closed", "lost"]

class Followup(BaseModel):
    id: int
    lead_id: int
    sales_id: int
    method: str
    content: str
    next_action: str
    created_at: str

class FollowupCreateRequest(BaseModel):
    lead_id: int
    method: str = Field(min_length=1, max_length=24)
    content: str = Field(min_length=1, max_length=800)
    next_action: str = ""

class FollowupUpdateRequest(BaseModel):
    method: str = Field(min_length=1, max_length=24)
    content: str = Field(min_length=1, max_length=800)
    next_action: str = ""

class KnowledgeFile(BaseModel):
    id: int
    filename: str
    original_filename: str
    content_type: str
    file_size: int
    status: str
    chunk_count: int
    vector_store_dir: str
    error_message: str
    created_at: str
    updated_at: str

class DashboardStats(BaseModel):
    property_count: int
    available_unit_count: int
    lead_count: int
    knowledge_file_count: int
    indexed_file_count: int

class ChatRequest(BaseModel):
    question: str = Field(min_length=1)
    conversation_id: int | None = None
    user_id: int | None = None

class ChatResponse(BaseModel):
    answer: str
    refused: bool
    intent: dict[str, Any]
    sources: list[dict[str, Any]]
    retrieval_scores: list[float]
    validation_status: str
    conversation_id: int

class LoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)

class LoginResponse(BaseModel):
    user: User

class UserCreateRequest(BaseModel):
    username: str = Field(min_length=2, max_length=32)
    display_name: str = Field(min_length=1, max_length=40)
    role: Role
    password: str = Field(min_length=6, max_length=80)
    is_active: bool = True

class UserUpdateRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=40)
    role: Role
    is_active: bool

class PasswordResetRequest(BaseModel):
    password: str = Field(min_length=6, max_length=80)
