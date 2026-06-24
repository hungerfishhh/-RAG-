from __future__ import annotations

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .rag_adapter import build_rag, index_knowledge_file
from .schemas import ChatRequest, ChatResponse, DashboardStats, KnowledgeFile, Lead, LoginRequest, LoginResponse, Property, Unit, User
from .security import require_role
from .services import add_message, create_conversation, dashboard_stats, ensure_ready, get_user_by_username, list_rows, save_knowledge_file

app = FastAPI(title="RealEstateRAGSales API", version="2.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.on_event("startup")
def startup() -> None:
    ensure_ready()

@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

@app.post("/api/auth/demo-login", response_model=LoginResponse)
def demo_login(payload: LoginRequest) -> LoginResponse:
    ensure_ready()
    user = get_user_by_username(payload.username)
    if not user:
        raise HTTPException(status_code=404, detail="Demo user not found")
    return LoginResponse(user=User(**user))

@app.get("/api/dashboard", response_model=DashboardStats)
def dashboard(_: dict = Depends(require_role("admin", "sales"))) -> DashboardStats:
    ensure_ready()
    return DashboardStats(**dashboard_stats())

@app.get("/api/users", response_model=list[User])
def users(_: dict = Depends(require_role("admin"))) -> list[User]:
    ensure_ready()
    return [User(**row) for row in list_rows("users")]

@app.get("/api/properties", response_model=list[Property])
def properties() -> list[Property]:
    ensure_ready()
    return [Property(**row) for row in list_rows("properties")]

@app.get("/api/units", response_model=list[Unit])
def units() -> list[Unit]:
    ensure_ready()
    return [Unit(**row) for row in list_rows("units")]

@app.get("/api/leads", response_model=list[Lead])
def leads(_: dict = Depends(require_role("admin", "sales"))) -> list[Lead]:
    ensure_ready()
    return [Lead(**row) for row in list_rows("leads")]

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
    sources = [{"source": source.source, "summary": source.summary, "content": source.content} for source in result.sources]
    add_message(conversation_id, "assistant", result.answer, sources=sources)
    return ChatResponse(answer=result.answer, refused=result.refused, intent={"name": result.intent.name, "confidence": result.intent.confidence, "slots": result.intent.slots}, sources=sources, retrieval_scores=result.retrieval_scores, validation_status=result.validation_status, conversation_id=conversation_id)
