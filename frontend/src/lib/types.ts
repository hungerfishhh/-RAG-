export type Role = "admin" | "sales" | "customer";
export interface User { id: number; username: string; display_name: string; role: Role; }
export interface DashboardStats { property_count: number; available_unit_count: number; lead_count: number; knowledge_file_count: number; indexed_file_count: number; }
export interface PropertyItem { id: number; name: string; city: string; district: string; address: string; average_price: number; status: string; tags: string; description: string; }
export interface UnitItem { id: number; property_id: number; building: string; room_no: string; layout: string; area_sqm: number; total_price_wan: number; status: string; highlights: string; }
export interface LeadItem { id: number; customer_name: string; phone: string; budget_min_wan: number | null; budget_max_wan: number | null; preferred_area: string; intent_level: string; assigned_sales_id: number | null; status: string; }
export interface KnowledgeFile { id: number; filename: string; original_filename: string; content_type: string; file_size: number; status: string; chunk_count: number; vector_store_dir: string; error_message: string; created_at: string; updated_at: string; }
export interface ChatResponse { answer: string; refused: boolean; intent: { name: string; confidence: number; slots: Record<string, string> }; sources: Array<{ source: string; summary: string; content: string }>; retrieval_scores: number[]; validation_status: string; conversation_id: number; }
