from __future__ import annotations

from pydantic import BaseModel, Field
from typing import Any, Literal

Role = Literal["admin", "sales", "customer"]

class User(BaseModel):
    id: int
    username: str
    display_name: str
    role: Role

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
    username: str

class LoginResponse(BaseModel):
    user: User
