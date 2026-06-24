import type { ChatResponse, DashboardStats, KnowledgeFile, LeadItem, PropertyItem, UnitItem, User } from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";

async function request<T>(path: string, userId: number, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-User-Id": String(userId), ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

export const api = {
  login(username: string): Promise<{ user: User }> { return request("/api/auth/demo-login", 1, { method: "POST", body: JSON.stringify({ username }) }); },
  dashboard(userId: number): Promise<DashboardStats> { return request("/api/dashboard", userId); },
  properties(userId: number): Promise<PropertyItem[]> { return request("/api/properties", userId); },
  units(userId: number): Promise<UnitItem[]> { return request("/api/units", userId); },
  leads(userId: number): Promise<LeadItem[]> { return request("/api/leads", userId); },
  knowledgeFiles(userId: number): Promise<KnowledgeFile[]> { return request("/api/knowledge-files", userId); },
  async uploadKnowledgeFile(userId: number, file: File): Promise<KnowledgeFile> {
    const data = new FormData();
    data.append("file", file);
    const response = await fetch(`${API_BASE}/api/knowledge-files`, { method: "POST", headers: { "X-User-Id": String(userId) }, body: data });
    if (!response.ok) throw new Error(await response.text());
    return response.json() as Promise<KnowledgeFile>;
  },
  chat(userId: number, question: string): Promise<ChatResponse> { return request("/api/ai/chat", userId, { method: "POST", body: JSON.stringify({ question, user_id: userId }) }); },
};
