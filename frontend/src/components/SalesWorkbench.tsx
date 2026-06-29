import { useEffect, useMemo, useState } from "react";
import { AiChat } from "./AiChat";
import { Metrics } from "./Metrics";
import { api } from "../lib/api";
import type { DashboardStats, FollowupCreateInput, FollowupItem, KnowledgeFile, LeadCreateInput, LeadItem, PropertyItem, UnitItem, User } from "../lib/types";

type SalesSection = "dashboard" | "leads" | "followups" | "matcher" | "ai" | "properties";
type LeadForm = { customer_name: string; phone: string; budget_min_wan: string; budget_max_wan: string; preferred_area: string; intent_level: "low" | "medium" | "high"; status: "new" | "following" | "visited" | "closed" | "lost"; };
type FollowupForm = { lead_id: number; method: string; content: string; next_action: string };

const salesNav: Array<{ id: SalesSection; label: string; description: string }> = [
  { id: "dashboard", label: "工作台", description: "今日任务和销售指标" },
  { id: "leads", label: "线索管理", description: "我的客户线索" },
  { id: "followups", label: "跟进记录", description: "新增、编辑和删除跟进" },
  { id: "matcher", label: "房源匹配", description: "按客户需求推荐房源" },
  { id: "ai", label: "AI 助手", description: "基于知识库回答客户问题" },
  { id: "properties", label: "房源信息", description: "查看全部房源信息" },
];

const leadStatusText: Record<string, string> = { new: "新线索", following: "跟进中", visited: "已到访", closed: "已成交", lost: "已流失" };
const intentText: Record<string, string> = { high: "高意向", medium: "中意向", low: "低意向" };
const followupMethods = ["电话", "微信", "到访", "复访", "其他"];
const PROPERTY_PAGE_SIZE = 8;
const MATCHER_PAGE_SIZE = 6;

function emptyLeadForm(): LeadForm {
  return { customer_name: "", phone: "", budget_min_wan: "", budget_max_wan: "", preferred_area: "", intent_level: "medium", status: "new" };
}

function leadToForm(lead: LeadItem): LeadForm {
  return {
    customer_name: lead.customer_name,
    phone: lead.phone,
    budget_min_wan: lead.budget_min_wan == null ? "" : String(lead.budget_min_wan),
    budget_max_wan: lead.budget_max_wan == null ? "" : String(lead.budget_max_wan),
    preferred_area: lead.preferred_area,
    intent_level: lead.intent_level as LeadForm["intent_level"],
    status: lead.status as LeadForm["status"],
  };
}

function formToLeadPayload(form: LeadForm, userId: number): LeadCreateInput {
  const minBudget = Number(form.budget_min_wan);
  const maxBudget = Number(form.budget_max_wan);
  return {
    customer_name: form.customer_name.trim(),
    phone: form.phone.trim(),
    budget_min_wan: form.budget_min_wan.trim() && !Number.isNaN(minBudget) ? minBudget : null,
    budget_max_wan: form.budget_max_wan.trim() && !Number.isNaN(maxBudget) ? maxBudget : null,
    preferred_area: form.preferred_area.trim(),
    intent_level: form.intent_level,
    assigned_sales_id: userId,
    status: form.status,
  };
}

function parseError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const body = JSON.parse(err.message) as { detail?: string };
    return body.detail || fallback;
  } catch {
    return err.message || fallback;
  }
}

function statusText(status: string): string {
  const labels: Record<string, string> = { available: "可售", reserved: "认购", sold: "已售" };
  return labels[status] ?? status;
}

export function SalesWorkbench(props: { user: User; onLogout: () => void; error: string; stats: DashboardStats | null; properties: PropertyItem[]; units: UnitItem[]; leads: LeadItem[]; knowledgeFiles: KnowledgeFile[]; onRefresh: () => void }) {
  const { user, onLogout, error, stats, properties, units, leads, knowledgeFiles, onRefresh } = props;
  const [activeSection, setActiveSection] = useState<SalesSection>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const activeNav = salesNav.find((item) => item.id === activeSection) ?? salesNav[0];
  const visibleLeads = useMemo(() => leads.filter((lead) => lead.assigned_sales_id === user.id || lead.assigned_sales_id == null), [leads, user.id]);
  const liveStats = stats ? { ...stats, lead_count: visibleLeads.length, available_unit_count: units.filter((unit) => unit.status === "available").length } : stats;

  return (
    <main className={sidebarCollapsed ? "admin-shell sales-shell sidebar-collapsed" : "admin-shell sales-shell"}>
      <aside className="sidebar">
        <div className="brand-block">
          <img src="/aurelia-skyline-icon.png" alt="AURELIA SKYLINE 品牌徽标" />
          <div className="brand-copy"><strong>Aurelia Skyline</strong><span>销售工作台</span></div>
        </div>
        <div className="current-user"><span>{user.display_name.slice(0, 1)}</span><div><strong>{user.display_name}</strong><small>销售 / {user.username}</small></div></div>
        <nav className="side-nav">
          {salesNav.map((item) => <button className={activeSection === item.id ? "active" : ""} key={item.id} onClick={() => setActiveSection(item.id)} type="button"><strong>{item.label}</strong><small>{item.description}</small></button>)}
        </nav>
        <button className="logout-button" onClick={onLogout} type="button">退出登录</button>
      </aside>
      <section className="admin-main">
        <header className="topbar">
          <div><p>{activeNav.label}</p><h1>{activeNav.description}</h1></div>
          <div className="topbar-actions">
            <button className="sidebar-toggle" onClick={() => setSidebarCollapsed((value) => !value)} type="button">{sidebarCollapsed ? "展开侧栏" : "隐藏侧栏"}</button>
            <span>奥瑞天境销售端</span>
            <button onClick={onRefresh} type="button">刷新数据</button>
          </div>
        </header>
        {error && <div className="global-error">{error}</div>}
        <div className="content-transition" key={activeSection}>
          <SalesContent activeSection={activeSection} currentUser={user} stats={liveStats} properties={properties} units={units} leads={visibleLeads} knowledgeFiles={knowledgeFiles} onRefresh={onRefresh} />
        </div>
      </section>
    </main>
  );
}

function SalesContent(props: { activeSection: SalesSection; currentUser: User; stats: DashboardStats | null; properties: PropertyItem[]; units: UnitItem[]; leads: LeadItem[]; knowledgeFiles: KnowledgeFile[]; onRefresh: () => void }) {
  const { activeSection, currentUser, stats, properties, units, leads, knowledgeFiles, onRefresh } = props;
  if (activeSection === "leads") return <SalesLeadManager currentUser={currentUser} leads={leads} onRefresh={onRefresh} />;
  if (activeSection === "followups") return <SalesFollowupManager currentUser={currentUser} leads={leads} />;
  if (activeSection === "matcher") return <SalesPropertyMatcher properties={properties} units={units} leads={leads} />;
  if (activeSection === "ai") return <AiChat user={currentUser} />;
  if (activeSection === "properties") return <SalesPropertyInventory properties={properties} units={units} />;
  return <SalesDashboard stats={stats} units={units} leads={leads} knowledgeFiles={knowledgeFiles} />;
}

function SalesDashboard({ stats, units, leads, knowledgeFiles }: { stats: DashboardStats | null; units: UnitItem[]; leads: LeadItem[]; knowledgeFiles: KnowledgeFile[] }) {
  const highIntent = leads.filter((lead) => lead.intent_level === "high");
  const openLeads = leads.filter((lead) => lead.status === "new" || lead.status === "following");
  const recentLeads = leads.slice(0, 4);
  return (
    <section className="module-stack">
      <Metrics stats={stats} />
      <div className="sales-dashboard-grid">
        <section className="panel">
          <div className="section-title"><span>今日任务</span><strong>优先跟进</strong></div>
          <div className="sales-task-list">
            <article><strong>{openLeads.length}</strong><span>待跟进线索</span></article>
            <article><strong>{highIntent.length}</strong><span>高意向客户</span></article>
            <article><strong>{units.filter((unit) => unit.status === "available").length}</strong><span>可售房源</span></article>
            <article><strong>{knowledgeFiles.filter((file) => file.status === "indexed").length}</strong><span>可用资料</span></article>
          </div>
        </section>
        <section className="panel">
          <div className="section-title"><span>最近线索</span><strong>客户跟进队列</strong></div>
          <div className="lead-list">
            {recentLeads.map((lead) => <LeadSummaryCard lead={lead} key={lead.id} />)}
            {recentLeads.length === 0 && <p className="muted-text">暂无分配线索</p>}
          </div>
        </section>
      </div>
    </section>
  );
}

function LeadSummaryCard({ lead, onEdit }: { lead: LeadItem; onEdit?: (lead: LeadItem) => void }) {
  return (
    <article className="lead-card sales-lead-card">
      <div><h3>{lead.customer_name}</h3><p>{lead.preferred_area || "不限区域"} · {lead.budget_min_wan ?? "-"}-{lead.budget_max_wan ?? "-"} 万</p><small>{lead.phone}</small></div>
      <div className="sales-lead-state"><span className={`intent ${lead.intent_level}`}>{intentText[lead.intent_level] ?? lead.intent_level}</span><small>{leadStatusText[lead.status] ?? lead.status}</small>{onEdit && <button className="text-action" onClick={() => onEdit(lead)} type="button">编辑</button>}</div>
    </article>
  );
}

function SalesLeadManager({ currentUser, leads, onRefresh }: { currentUser: User; leads: LeadItem[]; onRefresh: () => void }) {
  const [query, setQuery] = useState("");
  const [intentFilter, setIntentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<LeadItem | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [form, setForm] = useState<LeadForm>(emptyLeadForm());
  const [message, setMessage] = useState("");

  const filtered = useMemo(() => leads.filter((lead) => {
    const matchedText = `${lead.customer_name} ${lead.phone} ${lead.preferred_area}`.toLowerCase().includes(query.toLowerCase());
    return matchedText && (intentFilter === "all" || lead.intent_level === intentFilter) && (statusFilter === "all" || lead.status === statusFilter);
  }), [intentFilter, leads, query, statusFilter]);

  function openCreate(): void {
    setEditing(null);
    setForm(emptyLeadForm());
    setMessage("");
    setModalMode("create");
  }

  function openEdit(lead: LeadItem): void {
    setEditing(lead);
    setForm(leadToForm(lead));
    setMessage("");
    setModalMode("edit");
  }

  async function saveLead(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMessage("");
    try {
      const payload = formToLeadPayload(form, currentUser.id);
      if (editing) await api.updateLead(currentUser.id, editing.id, payload);
      else await api.createLead(currentUser.id, payload);
      setModalMode(null);
      setEditing(null);
      onRefresh();
    } catch (err) {
      setMessage(parseError(err, "线索保存失败"));
    }
  }

  return (
    <section className="module-stack">
      <div className="table-card">
        <div className="table-toolbar sales-toolbar">
          <div className="toolbar-copy"><strong>我的线索</strong><small>销售可新增线索，并维护状态和意向等级。</small></div>
          <input placeholder="搜索客户、电话或区域" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select value={intentFilter} onChange={(event) => setIntentFilter(event.target.value)}><option value="all">全部意向</option><option value="high">高意向</option><option value="medium">中意向</option><option value="low">低意向</option></select>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">全部状态</option><option value="new">新线索</option><option value="following">跟进中</option><option value="visited">已到访</option><option value="closed">已成交</option><option value="lost">已流失</option></select>
          <button className="primary-action" onClick={openCreate} type="button">新增线索</button>
        </div>
        <table>
          <thead><tr><th>客户</th><th>预算</th><th>偏好</th><th>意向</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            {filtered.map((lead) => <tr key={lead.id}><td><strong>{lead.customer_name}</strong><small>{lead.phone}</small></td><td>{lead.budget_min_wan ?? "-"}-{lead.budget_max_wan ?? "-"} 万</td><td>{lead.preferred_area || "不限"}</td><td><span className={`intent ${lead.intent_level}`}>{intentText[lead.intent_level] ?? lead.intent_level}</span></td><td>{leadStatusText[lead.status] ?? lead.status}</td><td><button className="text-action" onClick={() => openEdit(lead)} type="button">查看/编辑</button></td></tr>)}
            {filtered.length === 0 && <tr><td colSpan={6} className="empty-cell">没有匹配线索</td></tr>}
          </tbody>
        </table>
      </div>
      {modalMode && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setModalMode(null)}>
          <section className="modal-card" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
            <form onSubmit={saveLead}>
              <div className="form-heading"><p>{modalMode === "edit" ? "编辑线索" : "新增线索"}</p><h2>{editing?.customer_name ?? "客户资料"}</h2></div>
              <div className="form-grid two-columns">
                <label><span>客户姓名</span><input value={form.customer_name} onChange={(event) => setForm({ ...form, customer_name: event.target.value })} required /></label>
                <label><span>电话</span><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required /></label>
                <label><span>最低预算万</span><input value={form.budget_min_wan} onChange={(event) => setForm({ ...form, budget_min_wan: event.target.value })} inputMode="decimal" /></label>
                <label><span>最高预算万</span><input value={form.budget_max_wan} onChange={(event) => setForm({ ...form, budget_max_wan: event.target.value })} inputMode="decimal" /></label>
                <label><span>偏好区域</span><input value={form.preferred_area} onChange={(event) => setForm({ ...form, preferred_area: event.target.value })} /></label>
                <label><span>意向等级</span><select value={form.intent_level} onChange={(event) => setForm({ ...form, intent_level: event.target.value as LeadForm["intent_level"] })}><option value="high">高意向</option><option value="medium">中意向</option><option value="low">低意向</option></select></label>
                <label><span>状态</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as LeadForm["status"] })}><option value="new">新线索</option><option value="following">跟进中</option><option value="visited">已到访</option><option value="closed">已成交</option><option value="lost">已流失</option></select></label>
              </div>
              {message && <p className="upload-message">{message}</p>}
              <div className="form-actions"><button className="secondary-action" onClick={() => setModalMode(null)} type="button">取消</button><button className="primary-action" type="submit">保存线索</button></div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function SalesFollowupManager({ currentUser, leads }: { currentUser: User; leads: LeadItem[] }) {
  const [selectedLeadId, setSelectedLeadId] = useState<number>(leads[0]?.id ?? 0);
  const [followups, setFollowups] = useState<FollowupItem[]>([]);
  const [editing, setEditing] = useState<FollowupItem | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [form, setForm] = useState<FollowupForm>({ lead_id: leads[0]?.id ?? 0, method: "电话", content: "", next_action: "" });
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!selectedLeadId && leads[0]) setSelectedLeadId(leads[0].id);
  }, [leads, selectedLeadId]);

  useEffect(() => {
    async function load(): Promise<void> {
      if (!selectedLeadId) {
        setFollowups([]);
        return;
      }
      try { setFollowups(await api.followups(currentUser.id, selectedLeadId)); }
      catch (err) { setMessage(parseError(err, "跟进记录加载失败")); }
    }
    void load();
  }, [currentUser.id, selectedLeadId]);

  async function refreshFollowups(): Promise<void> {
    if (selectedLeadId) setFollowups(await api.followups(currentUser.id, selectedLeadId));
  }

  function openCreate(): void {
    setEditing(null);
    setForm({ lead_id: selectedLeadId, method: "电话", content: "", next_action: "" });
    setMessage("");
    setModalMode("create");
  }

  function openEdit(item: FollowupItem): void {
    setEditing(item);
    setForm({ lead_id: item.lead_id, method: item.method, content: item.content, next_action: item.next_action });
    setMessage("");
    setModalMode("edit");
  }

  async function saveFollowup(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMessage("");
    try {
      const payload: FollowupCreateInput = { lead_id: form.lead_id, method: form.method, content: form.content.trim(), next_action: form.next_action.trim() };
      if (editing) await api.updateFollowup(currentUser.id, editing.id, { method: payload.method, content: payload.content, next_action: payload.next_action });
      else await api.createFollowup(currentUser.id, payload);
      setModalMode(null);
      await refreshFollowups();
    } catch (err) {
      setMessage(parseError(err, "跟进记录保存失败"));
    }
  }

  async function deleteFollowup(item: FollowupItem): Promise<void> {
    setMessage("");
    try {
      await api.deleteFollowup(currentUser.id, item.id);
      await refreshFollowups();
    } catch (err) {
      setMessage(parseError(err, "跟进记录删除失败"));
    }
  }

  return (
    <section className="module-stack">
      <div className="module-heading"><div><p>跟进记录</p><h2>按客户查看和维护跟进</h2></div><button className="primary-action" disabled={!selectedLeadId} onClick={openCreate} type="button">新增跟进</button></div>
      <section className="panel followup-filter">
        <label><span>选择客户</span><select value={selectedLeadId} onChange={(event) => setSelectedLeadId(Number(event.target.value))}>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.customer_name} / {leadStatusText[lead.status] ?? lead.status}</option>)}</select></label>
      </section>
      <section className="table-card">
        <table>
          <thead><tr><th>方式</th><th>内容</th><th>下一步</th><th>时间</th><th>操作</th></tr></thead>
          <tbody>
            {followups.map((item) => <tr key={item.id}><td><span className="status uploaded">{item.method}</span></td><td>{item.content}</td><td>{item.next_action || "-"}</td><td>{item.created_at}</td><td><div className="row-actions"><button className="text-action" onClick={() => openEdit(item)} type="button">编辑</button><button className="text-action danger" onClick={() => void deleteFollowup(item)} type="button">删除</button></div></td></tr>)}
            {followups.length === 0 && <tr><td colSpan={5} className="empty-cell">暂无跟进记录</td></tr>}
          </tbody>
        </table>
      </section>
      {message && <p className="upload-message">{message}</p>}
      {modalMode && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setModalMode(null)}>
          <section className="modal-card" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
            <form onSubmit={saveFollowup}>
              <div className="form-heading"><p>{modalMode === "edit" ? "编辑跟进" : "新增跟进"}</p><h2>{leads.find((lead) => lead.id === form.lead_id)?.customer_name ?? "客户跟进"}</h2></div>
              <label><span>跟进方式</span><select value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>{followupMethods.map((method) => <option key={method} value={method}>{method}</option>)}</select></label>
              <label><span>跟进内容</span><textarea value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} rows={4} required /></label>
              <label><span>下一步动作</span><input value={form.next_action} onChange={(event) => setForm({ ...form, next_action: event.target.value })} placeholder="例如：周末邀约看房" /></label>
              <div className="form-actions"><button className="secondary-action" onClick={() => setModalMode(null)} type="button">取消</button><button className="primary-action" type="submit">保存跟进</button></div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function SalesPropertyMatcher({ properties, units, leads }: { properties: PropertyItem[]; units: UnitItem[]; leads: LeadItem[] }) {
  const [leadId, setLeadId] = useState<number>(leads[0]?.id ?? 0);
  const [layout, setLayout] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [status, setStatus] = useState("available");
  const [results, setResults] = useState<UnitItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [page, setPage] = useState(1);
  const property = properties[0];
  const selectedLead = leads.find((lead) => lead.id === leadId);
  const totalPages = pageCount(results.length, MATCHER_PAGE_SIZE);
  const currentPage = Math.min(page, totalPages);
  const pagedResults = results.slice((currentPage - 1) * MATCHER_PAGE_SIZE, currentPage * MATCHER_PAGE_SIZE);

  useEffect(() => {
    if (!leadId && leads[0]) setLeadId(leads[0].id);
  }, [leadId, leads]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function searchUnits(): void {
    const budgetLimit = Number(maxBudget || selectedLead?.budget_max_wan || 0);
    const matchedUnits = units.filter((unit) => {
      const matchedStatus = status === "all" || unit.status === status;
      const matchedLayout = !layout.trim() || unit.layout.includes(layout.trim());
      const matchedBudget = !budgetLimit || unit.total_price_wan <= budgetLimit;
      return matchedStatus && matchedLayout && matchedBudget;
    });
    setResults(matchedUnits);
    setSearched(true);
    setPage(1);
  }

  return (
    <section className="module-stack">
      <section className="panel matcher-filter">
        <div className="section-title"><span>房源匹配</span><strong>{property?.name ?? "奥瑞天境"} 推荐房源</strong></div>
        <div className="form-grid matcher-grid">
          <label><span>客户</span><select value={leadId} onChange={(event) => setLeadId(Number(event.target.value))}>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.customer_name} / {lead.budget_max_wan ?? "-"} 万</option>)}</select></label>
          <label><span>户型关键词</span><input value={layout} onChange={(event) => setLayout(event.target.value)} placeholder="三房、四房" /></label>
          <label><span>最高预算万</span><input value={maxBudget} onChange={(event) => setMaxBudget(event.target.value)} inputMode="decimal" placeholder={selectedLead?.budget_max_wan ? String(selectedLead.budget_max_wan) : "不限"} /></label>
          <label><span>销售状态</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="available">只看可售</option><option value="reserved">认购</option><option value="sold">已售</option><option value="all">全部</option></select></label>
          <button className="primary-action matcher-search" onClick={searchUnits} type="button">搜索房源</button>
        </div>
      </section>
      {searched && (
        <section className="table-card sales-matcher-results">
          <div className="table-toolbar inventory-toolbar"><div><strong>匹配结果</strong><small>{results.length === 0 ? "没有符合条件的房源" : `共找到 ${results.length} 套房源`}</small></div></div>
          <table>
            <thead><tr><th>楼盘</th><th>楼栋房号</th><th>户型</th><th>面积㎡</th><th>总价万</th><th>状态</th><th>亮点</th></tr></thead>
            <tbody>
              {pagedResults.map((unit) => <tr key={unit.id}><td><strong>{property?.name ?? "奥瑞天境"}</strong><small>{property ? `${property.city} · ${property.district}` : "项目房源池"}</small></td><td>{unit.building}-{unit.room_no}</td><td>{unit.layout}</td><td>{unit.area_sqm}</td><td>{unit.total_price_wan}</td><td><span className={`status ${unit.status}`}>{statusText(unit.status)}</span></td><td>{unit.highlights || "-"}</td></tr>)}
              {results.length === 0 && <tr><td colSpan={7} className="empty-cell">没有符合条件的房源，请调整预算、户型或状态。</td></tr>}
            </tbody>
          </table>
          <SalesPaginationControls page={currentPage} total={results.length} pageSize={MATCHER_PAGE_SIZE} onPageChange={setPage} />
        </section>
      )}
    </section>
  );
}

function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

function SalesPaginationControls({ page, total, pageSize, onPageChange }: { page: number; total: number; pageSize: number; onPageChange: (page: number) => void }) {
  const totalPages = pageCount(total, pageSize);
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div className="pagination-bar">
      <span>{total === 0 ? "暂无数据" : `${start}-${end} / ${total}`}</span>
      <div>
        <button className="text-action" disabled={page <= 1} onClick={() => onPageChange(page - 1)} type="button">上一页</button>
        <strong>{page} / {totalPages}</strong>
        <button className="text-action" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} type="button">下一页</button>
      </div>
    </div>
  );
}

function SalesPropertyInventory({ properties, units }: { properties: PropertyItem[]; units: UnitItem[] }) {
  const [page, setPage] = useState(1);
  const property = properties[0];
  const totalPages = pageCount(units.length, PROPERTY_PAGE_SIZE);
  const currentPage = Math.min(page, totalPages);
  const pagedUnits = units.slice((currentPage - 1) * PROPERTY_PAGE_SIZE, currentPage * PROPERTY_PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  return (
    <section className="table-card sales-property-table">
      <div className="table-toolbar inventory-toolbar"><div><strong>全部房源信息</strong><small>销售端仅可查看，不提供新增、编辑或删除操作。</small></div></div>
      <table>
        <thead><tr><th>楼盘</th><th>楼栋房号</th><th>户型</th><th>面积㎡</th><th>总价万</th><th>状态</th><th>亮点</th></tr></thead>
        <tbody>
          {pagedUnits.map((unit) => <tr key={unit.id}><td><strong>{property?.name ?? "奥瑞天境"}</strong><small>{property ? `${property.city} · ${property.district}` : "项目房源池"}</small></td><td>{unit.building}-{unit.room_no}</td><td>{unit.layout}</td><td>{unit.area_sqm}</td><td>{unit.total_price_wan}</td><td><span className={`status ${unit.status}`}>{statusText(unit.status)}</span></td><td>{unit.highlights || "-"}</td></tr>)}
          {units.length === 0 && <tr><td colSpan={7} className="empty-cell">暂无房源信息</td></tr>}
        </tbody>
      </table>
      <SalesPaginationControls page={currentPage} total={units.length} pageSize={PROPERTY_PAGE_SIZE} onPageChange={setPage} />
    </section>
  );
}
