from __future__ import annotations

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .rag_adapter import build_rag, index_knowledge_file
from .schemas import (
    ChatRequest,
    ChatResponse,
    CustomerInquiryRequest,
    DashboardStats,
    KnowledgeFile,
    Lead,
    LeadCreateRequest,
    LeadUpdateRequest,
    Followup,
    FollowupCreateRequest,
    FollowupUpdateRequest,
    LoginRequest,
    LoginResponse,
    PasswordResetRequest,
    Property,
    Unit,
    User,
    UserCreateRequest,
    UserUpdateRequest,
)
from .security import require_role
from .services import (
    add_message,
    authenticate_user,
    create_conversation,
    create_customer_inquiry,
    create_followup,
    create_lead,
    create_user,
    dashboard_stats,
    delete_followup,
    delete_user,
    ensure_ready,
    list_followups_for_user,
    list_leads_for_user,
    list_rows,
    reset_user_password,
    save_knowledge_file,
    update_followup,
    update_lead,
    update_user,
)

app = FastAPI(title="AureliaSkylineRAGSales API", version="2.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "null"],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup() -> None:
    ensure_ready()

@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

@app.post("/api/auth/demo-login", response_model=LoginResponse)
def demo_login(payload: LoginRequest) -> LoginResponse:
    ensure_ready()
    user = authenticate_user(payload.username, payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    return LoginResponse(user=User(**user))

@app.get("/api/dashboard", response_model=DashboardStats)
def dashboard(_: dict = Depends(require_role("admin", "sales"))) -> DashboardStats:
    ensure_ready()
    return DashboardStats(**dashboard_stats())

@app.get("/api/users", response_model=list[User])
def users(_: dict = Depends(require_role("admin"))) -> list[User]:
    ensure_ready()
    return [User(**row) for row in list_rows("users")]

@app.post("/api/users", response_model=User)
def add_user(payload: UserCreateRequest, _: dict = Depends(require_role("admin"))) -> User:
    ensure_ready()
    return User(**create_user(payload.username, payload.display_name, payload.role, payload.password, payload.is_active))

@app.put("/api/users/{user_id}", response_model=User)
def edit_user(user_id: int, payload: UserUpdateRequest, _: dict = Depends(require_role("admin"))) -> User:
    ensure_ready()
    return User(**update_user(user_id, payload.display_name, payload.role, payload.is_active))

@app.post("/api/users/{user_id}/reset-password", response_model=User)
def reset_password(user_id: int, payload: PasswordResetRequest, _: dict = Depends(require_role("admin"))) -> User:
    ensure_ready()
    return User(**reset_user_password(user_id, payload.password))

@app.delete("/api/users/{user_id}")
def remove_user(user_id: int, current_user: dict = Depends(require_role("admin"))) -> dict[str, bool]:
    ensure_ready()
    delete_user(user_id, current_user["id"])
    return {"ok": True}

@app.get("/api/properties", response_model=list[Property])
def properties() -> list[Property]:
    ensure_ready()
    return [Property(**row) for row in list_rows("properties")]

@app.get("/api/units", response_model=list[Unit])
def units() -> list[Unit]:
    ensure_ready()
    return [Unit(**row) for row in list_rows("units")]

@app.get("/api/leads", response_model=list[Lead])
def leads(current_user: dict = Depends(require_role("admin", "sales"))) -> list[Lead]:
    ensure_ready()
    return [Lead(**row) for row in list_leads_for_user(current_user)]

@app.post("/api/leads", response_model=Lead)
def add_lead(payload: LeadCreateRequest, current_user: dict = Depends(require_role("admin", "sales"))) -> Lead:
    ensure_ready()
    return Lead(**create_lead(payload.dict(), current_user))

@app.put("/api/leads/{lead_id}", response_model=Lead)
def edit_lead(lead_id: int, payload: LeadUpdateRequest, current_user: dict = Depends(require_role("admin", "sales"))) -> Lead:
    ensure_ready()
    return Lead(**update_lead(lead_id, payload.dict(), current_user))


@app.post("/api/customer/inquiries", response_model=Lead)
def add_customer_inquiry(payload: CustomerInquiryRequest, current_user: dict = Depends(require_role("customer"))) -> Lead:
    ensure_ready()
    return Lead(**create_customer_inquiry(payload.dict(), current_user))

@app.get("/api/followups", response_model=list[Followup])
def followups(lead_id: int | None = Query(default=None), current_user: dict = Depends(require_role("admin", "sales"))) -> list[Followup]:
    ensure_ready()
    return [Followup(**row) for row in list_followups_for_user(current_user, lead_id)]

@app.post("/api/followups", response_model=Followup)
def add_followup(payload: FollowupCreateRequest, current_user: dict = Depends(require_role("admin", "sales"))) -> Followup:
    ensure_ready()
    return Followup(**create_followup(payload.dict(), current_user))

@app.put("/api/followups/{followup_id}", response_model=Followup)
def edit_followup(followup_id: int, payload: FollowupUpdateRequest, current_user: dict = Depends(require_role("admin", "sales"))) -> Followup:
    ensure_ready()
    return Followup(**update_followup(followup_id, payload.dict(), current_user))

@app.delete("/api/followups/{followup_id}")
def remove_followup(followup_id: int, current_user: dict = Depends(require_role("admin", "sales"))) -> dict[str, bool]:
    ensure_ready()
    delete_followup(followup_id, current_user)
    return {"ok": True}

@app.get("/api/knowledge-files", response_model=list[KnowledgeFile])
def knowledge_files(_: dict = Depends(require_role("admin", "sales"))) -> list[KnowledgeFile]:
    ensure_ready()
    return [KnowledgeFile(**row) for row in list_rows("knowledge_files")]

@app.post("/api/knowledge-files", response_model=KnowledgeFile)
async def upload_knowledge_file(file: UploadFile = File(...), user: dict = Depends(require_role("admin", "sales"))) -> KnowledgeFile:
    ensure_ready()
    content = await file.read()
    row = save_knowledge_file(file.filename or "knowledge-file", file.content_type or "", content, user["id"])
    index_knowledge_file(row["id"], row["storage_path"])
    refreshed = [item for item in list_rows("knowledge_files") if item["id"] == row["id"]][0]
    return KnowledgeFile(**refreshed)

@app.post("/api/ai/chat", response_model=ChatResponse)
def ai_chat(payload: ChatRequest) -> ChatResponse:
    ensure_ready()
    conversation_id = payload.conversation_id or create_conversation(payload.question, customer_id=payload.user_id)
    add_message(conversation_id, "user", payload.question)
    result = build_rag().answer(payload.question)
    add_message(conversation_id, "assistant", result.answer)
    return ChatResponse(answer=result.answer, refused=result.refused, intent={"name": result.intent.name, "confidence": result.intent.confidence, "slots": result.intent.slots}, sources=[], retrieval_scores=[], validation_status=result.validation_status, conversation_id=conversation_id)
