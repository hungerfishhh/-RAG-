import type { ChatResponse, DashboardStats, FollowupCreateInput, FollowupItem, FollowupUpdateInput, KnowledgeFile, LeadCreateInput, LeadItem, LeadUpdateInput, PropertyItem, UnitItem, User, UserCreateInput, UserUpdateInput } from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

async function request<T>(path: string, userId: number, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-User-Id": String(userId), ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

export const api = {
  login(username: string, password: string): Promise<{ user: User }> {
    return publicRequest("/api/auth/demo-login", { method: "POST", body: JSON.stringify({ username, password }) });
  },
  dashboard(userId: number): Promise<DashboardStats> { return request("/api/dashboard", userId); },
  users(userId: number): Promise<User[]> { return request("/api/users", userId); },
  createUser(userId: number, payload: UserCreateInput): Promise<User> { return request("/api/users", userId, { method: "POST", body: JSON.stringify(payload) }); },
  updateUser(userId: number, targetUserId: number, payload: UserUpdateInput): Promise<User> { return request(`/api/users/${targetUserId}`, userId, { method: "PUT", body: JSON.stringify(payload) }); },
  resetUserPassword(userId: number, targetUserId: number, password: string): Promise<User> { return request(`/api/users/${targetUserId}/reset-password`, userId, { method: "POST", body: JSON.stringify({ password }) }); },
  deleteUser(userId: number, targetUserId: number): Promise<{ ok: boolean }> { return request(`/api/users/${targetUserId}`, userId, { method: "DELETE" }); },
  properties(userId: number): Promise<PropertyItem[]> { return request("/api/properties", userId); },
  units(userId: number): Promise<UnitItem[]> { return request("/api/units", userId); },
  leads(userId: number): Promise<LeadItem[]> { return request("/api/leads", userId); },
  createLead(userId: number, payload: LeadCreateInput): Promise<LeadItem> { return request("/api/leads", userId, { method: "POST", body: JSON.stringify(payload) }); },
  updateLead(userId: number, leadId: number, payload: LeadUpdateInput): Promise<LeadItem> { return request(`/api/leads/${leadId}`, userId, { method: "PUT", body: JSON.stringify(payload) }); },
  createCustomerInquiry(userId: number, payload: LeadCreateInput): Promise<LeadItem> { return request("/api/customer/inquiries", userId, { method: "POST", body: JSON.stringify(payload) }); },
  followups(userId: number, leadId?: number): Promise<FollowupItem[]> { return request(`/api/followups${leadId ? `?lead_id=${leadId}` : ""}`, userId); },
  createFollowup(userId: number, payload: FollowupCreateInput): Promise<FollowupItem> { return request("/api/followups", userId, { method: "POST", body: JSON.stringify(payload) }); },
  updateFollowup(userId: number, followupId: number, payload: FollowupUpdateInput): Promise<FollowupItem> { return request(`/api/followups/${followupId}`, userId, { method: "PUT", body: JSON.stringify(payload) }); },
  deleteFollowup(userId: number, followupId: number): Promise<{ ok: boolean }> { return request(`/api/followups/${followupId}`, userId, { method: "DELETE" }); },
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
