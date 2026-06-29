import { useCallback, useEffect, useMemo, useState } from "react";
import { CustomerPortal } from "./components/CustomerPortal";
import { KnowledgeManager } from "./components/KnowledgeManager";
import { LeadBoard } from "./components/LeadBoard";
import { Metrics } from "./components/Metrics";
import { SalesWorkbench } from "./components/SalesWorkbench";
import { api } from "./lib/api";
import type { DashboardStats, KnowledgeFile, LeadItem, PropertyItem, Role, UnitItem, User, UserCreateInput } from "./lib/types";

type AdminSection = "overview" | "knowledge" | "users" | "property-upload" | "settings";
type UnitDraft = { id?: number; property_id: number; building: string; room_no: string; layout: string; area_sqm: string; total_price_wan: string; status: string; highlights: string; };
type ParsedPropertyFile = { drafts: UnitDraft[]; message: string };


const OVERVIEW_UNIT_PAGE_SIZE = 4;
const INVENTORY_PAGE_SIZE = 8;
const PREVIEW_PAGE_SIZE = 8;
const navItems: Array<{ id: AdminSection; label: string; description: string }> = [
  { id: "overview", label: "总览看板", description: "系统指标和近期业务" },
  { id: "knowledge", label: "RAG 知识库", description: "房源资料入库与索引状态" },
  { id: "users", label: "用户管理", description: "账号、角色和启停" },
  { id: "property-upload", label: "房源资料上传", description: "奥瑞天境房源批量识别" },
  { id: "settings", label: "系统设置", description: "后续配置入口" },
];

const roleLabels: Record<Role, string> = { admin: "管理员", sales: "销售", customer: "客户" };
const unitHeaderAliases: Record<keyof Omit<UnitDraft, "id" | "property_id">, string[]> = {
  building: ["楼栋", "楼幢", "楼号", "building"],
  room_no: ["房号", "房间号", "门牌", "room", "room_no"],
  layout: ["户型", "layout"],
  area_sqm: ["面积", "面积㎡", "建筑面积", "建筑面积㎡", "area", "area_sqm"],
  total_price_wan: ["总价", "总价万", "总价(万)", "total_price", "total_price_wan"],
  status: ["状态", "销售状态", "status"],
  highlights: ["亮点", "卖点", "备注", "highlights"],
};

function parseError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const body = JSON.parse(err.message) as { detail?: string };
    return body.detail || fallback;
  } catch {
    return err.message || fallback;
  }
}

function splitTableRow(row: string, separator: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < row.length; index += 1) {
    const char = row[index];
    const next = row[index + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === separator && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells.map((cell) => cell.replace(/^"|"$/g, ""));
}

function normalizeHeader(value: string): string {
  return value.trim().replace(/\s/g, "").toLowerCase();
}

function parsePropertyFileText(text: string, propertyId: number): ParsedPropertyFile {
  const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (rows.length < 2) throw new Error("文件至少需要包含表头和一行房源数据。");
  const separator = rows[0].includes("\t") ? "\t" : ",";
  const headers = splitTableRow(rows[0], separator);
  const headerIndex = (field: keyof Omit<UnitDraft, "id" | "property_id">) => headers.findIndex((header) => unitHeaderAliases[field].some((alias) => normalizeHeader(alias) === normalizeHeader(header)));
  const requiredFields: Array<keyof Omit<UnitDraft, "id" | "property_id" | "highlights">> = ["building", "room_no", "layout", "area_sqm", "total_price_wan", "status"];
  const missing = requiredFields.filter((field) => headerIndex(field) < 0);
  if (missing.length) throw new Error("文件格式不一致，请使用包含楼栋、房号、户型、面积、总价、状态的统一表头。");
  const drafts = rows.slice(1).map((row, index) => {
    const cells = splitTableRow(row, separator);
    const pick = (field: keyof Omit<UnitDraft, "id" | "property_id">) => {
      const index = headerIndex(field);
      return index >= 0 ? cells[index] ?? "" : "";
    };
    const status = pick("status").trim();
    return {
      id: Date.now() + index,
      property_id: propertyId,
      building: pick("building"),
      room_no: pick("room_no"),
      layout: pick("layout"),
      area_sqm: pick("area_sqm"),
      total_price_wan: pick("total_price_wan"),
      status: status === "认购" || status === "reserved" ? "reserved" : status === "已售" || status === "sold" ? "sold" : "available",
      highlights: pick("highlights"),
    };
  }).filter((item) => item.building || item.room_no || item.layout || item.area_sqm || item.total_price_wan);
  if (!drafts.length) throw new Error("没有解析到有效房源行，请检查文件内容。");
  return { drafts, message: `已解析 ${drafts.length} 条房源，请分页检查，确认无误后添加。` };
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [knowledgeFiles, setKnowledgeFiles] = useState<KnowledgeFile[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const refreshData = useCallback(async (currentUser: User): Promise<void> => {
    setError("");
    try {
      const [propertyData, unitData] = await Promise.all([api.properties(currentUser.id), api.units(currentUser.id)]);
      setProperties(propertyData);
      setUnits(unitData);
      if (currentUser.role !== "customer") {
        const [statData, leadData, fileData] = await Promise.all([api.dashboard(currentUser.id), api.leads(currentUser.id), api.knowledgeFiles(currentUser.id)]);
        setStats(statData);
        setLeads(leadData);
        setKnowledgeFiles(fileData);
      } else {
        setStats(null);
        setLeads([]);
        setKnowledgeFiles([]);
      }
      if (currentUser.role === "admin") setUsers(await api.users(currentUser.id));
    } catch (err) {
      setError(parseError(err, "数据加载失败"));
    }
  }, []);

  const login = useCallback(async (username: string, password: string): Promise<void> => {
    setError("");
    try {
      const nextUser = (await api.login(username, password)).user;
      setUser(nextUser);
      setActiveSection("overview");
      void refreshData(nextUser);
    } catch (err) {
      setError(parseError(err, "登录失败"));
    }
  }, [refreshData]);

  const logout = useCallback(() => {
    setUser(null);
    setStats(null);
    setLeads([]);
    setKnowledgeFiles([]);
    setUsers([]);
    setError("");
  }, []);

  const syncUnitDraftsToKnowledge = useCallback(async (drafts: UnitDraft[], reason: string): Promise<void> => {
    if (!user || user.role !== "admin" || drafts.length === 0) return;
    const property = getAureliaCrest(properties);
    const rows = drafts.map((draft, index) => [
      `房源 ${index + 1}`,
      `楼盘：${property.name}`,
      `城市区域：${property.city} ${property.district}`,
      `地址：${property.address}`,
      `楼栋房号：${draft.building.trim()}-${draft.room_no.trim()}`,
      `户型：${draft.layout.trim()}`,
      `面积：${Number(draft.area_sqm) || 0}㎡`,
      `总价：${Number(draft.total_price_wan) || 0}万`,
      `状态：${statusText(draft.status)}`,
      `亮点：${draft.highlights.trim() || "待补充"}`,
    ].join("\n"));
    const content = [`奥瑞天境房源信息同步`, `来源：${reason}`, ...rows].join("\n\n");
    const file = new File([content], `房源信息-${Date.now()}.txt`, { type: "text/plain" });
    try {
      const uploaded = await api.uploadKnowledgeFile(user.id, file);
      setKnowledgeFiles((items) => [uploaded, ...items]);
    } catch (err) {
      setError(parseError(err, "房源信息同步到 RAG 知识库失败"));
    }
  }, [properties, user]);

  const saveUnit = useCallback((draft: UnitDraft): void => {
    setUnits((items) => {
      const nextUnit: UnitItem = {
        id: draft.id ?? Date.now(),
        property_id: draft.property_id,
        building: draft.building.trim(),
        room_no: draft.room_no.trim(),
        layout: draft.layout.trim(),
        area_sqm: Number(draft.area_sqm) || 0,
        total_price_wan: Number(draft.total_price_wan) || 0,
        status: draft.status,
        highlights: draft.highlights.trim(),
      };
      if (draft.id) return items.map((item) => item.id === draft.id ? nextUnit : item);
      return [nextUnit, ...items];
    });
    void syncUnitDraftsToKnowledge([draft], draft.id ? "管理员手动修改房源" : "管理员手动新增房源");
  }, [syncUnitDraftsToKnowledge]);

  const saveUnits = useCallback((drafts: UnitDraft[]): void => {
    const createdAt = Date.now();
    setUnits((items) => {
      const nextUnits = drafts.map((draft, index): UnitItem => ({
        id: draft.id && items.some((item) => item.id === draft.id) ? createdAt + index : draft.id ?? createdAt + index,
        property_id: draft.property_id,
        building: draft.building.trim(),
        room_no: draft.room_no.trim(),
        layout: draft.layout.trim(),
        area_sqm: Number(draft.area_sqm) || 0,
        total_price_wan: Number(draft.total_price_wan) || 0,
        status: draft.status,
        highlights: draft.highlights.trim(),
      }));
      return [...nextUnits, ...items];
    });
    void syncUnitDraftsToKnowledge(drafts, "管理员上传房源信息文件");
  }, [syncUnitDraftsToKnowledge]);

  if (!user) return <LoginPage error={error} onLogin={login} />;
  if (user.role === "sales") return <SalesWorkbench user={user} onLogout={logout} error={error} stats={stats} properties={properties} units={units} leads={leads} knowledgeFiles={knowledgeFiles} onRefresh={() => void refreshData(user)} />;
  if (user.role === "customer") return <CustomerPortal user={user} onLogout={logout} error={error} properties={properties} units={units} onRefresh={() => void refreshData(user)} />;
  if (user.role !== "admin") return <RolePlaceholder user={user} onLogout={logout} error={error} />;

  const activeNav = navItems.find((item) => item.id === activeSection) ?? navItems[0];
  const liveStats = stats ? { ...stats, available_unit_count: units.filter((unit) => unit.status === "available").length } : stats;
  return (
    <main className={sidebarCollapsed ? "admin-shell sidebar-collapsed" : "admin-shell"}>
      <aside className="sidebar">
        <div className="brand-block">
          <img src="/aurelia-skyline-icon.png" alt="AURELIA SKYLINE 品牌徽标" />
          <div className="brand-copy"><strong>Aurelia Skyline</strong><span>房地产销售智能中枢</span></div>
        </div>
        <div className="current-user"><span>{user.display_name.slice(0, 1)}</span><div><strong>{user.display_name}</strong><small>{roleLabels[user.role]} / {user.username}</small></div></div>
        <nav className="side-nav">
          {navItems.map((item) => <button className={activeSection === item.id ? "active" : ""} key={item.id} onClick={() => setActiveSection(item.id)} type="button"><strong>{item.label}</strong><small>{item.description}</small></button>)}
        </nav>
        <button className="logout-button" onClick={logout} type="button">退出登录</button>
      </aside>
      <section className="admin-main">
        <header className="topbar">
          <div><p>{activeNav.label}</p><h1>{activeNav.description}</h1></div>
          <div className="topbar-actions">
            <button className="sidebar-toggle" onClick={() => setSidebarCollapsed((value) => !value)} type="button">{sidebarCollapsed ? "展开侧栏" : "隐藏侧栏"}</button>
            <span>奥瑞天境数据中枢</span>
            <button onClick={() => void refreshData(user)} type="button">刷新数据</button>
          </div>
        </header>
        {error && <div className="global-error">{error}</div>}
        <div className="content-transition" key={activeSection}>
          <AdminContent activeSection={activeSection} currentUser={user} stats={liveStats} properties={properties} units={units} leads={leads} knowledgeFiles={knowledgeFiles} users={users} onRefresh={() => void refreshData(user)} onUnitSaved={saveUnit} onUnitsSaved={saveUnits} />
        </div>
      </section>
    </main>
  );
}

function LoginPage({ error, onLogin }: { error: string; onLogin: (username: string, password: string) => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setLoading(true);
    try { await onLogin(username.trim(), password); }
    finally { setLoading(false); }
  }

  return (
    <main className="login-page real-login">
      <section className="login-hero real-login-hero" aria-label="系统介绍">
        <div className="login-brand-mark">R</div>
        <p>AureliaSkylineRAGSales</p>
        <h1>房地产销售 RAG 管理平台</h1>
        <span>统一管理销售知识库、房源资料、用户权限和 AI 销售问答，让每一次客户咨询都有可信来源。</span>
        <div className="login-signal-grid" aria-hidden="true">
          <article><strong>RAG</strong><span>知识库检索</span></article>
          <article><strong>CRM</strong><span>线索跟进</span></article>
          <article><strong>OPS</strong><span>后台运营</span></article>
        </div>
        <div className="login-orbit orbit-one" />
        <div className="login-orbit orbit-two" />
      </section>
      <form className="login-card real-login-card" onSubmit={handleSubmit}>
        <div className="login-card-header">
          <span>安全登录</span>
          <h2>欢迎回来</h2>
          <p>请输入系统账号与密码进入对应角色工作台。</p>
        </div>
        <label className="login-field"><span>账号</span><input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" placeholder="请输入账号" /></label>
        <label className="login-field"><span>密码</span><input value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="请输入密码" type="password" /></label>
        {error && <div className="global-error compact">{error}</div>}
        <button className="primary-action login-submit" disabled={loading || !username.trim() || !password} type="submit"><span>{loading ? "正在验证..." : "登录系统"}</span></button>
        <div className="login-card-footer"><span>FastAPI</span><span>SQLite</span><span>RAG</span></div>
      </form>
    </main>
  );
}

function RolePlaceholder({ user, onLogout, error }: { user: User; onLogout: () => void; error: string }) {
  return (
    <main className="placeholder-page">
      <section className="placeholder-card">
        <div className="role-chip">{roleLabels[user.role]}</div>
        <h1>{user.role === "sales" ? "销售工作台建设中" : "客户门户建设中"}</h1>
        <p>{user.display_name} 已登录。当前阶段先完成管理员后台，后续再开放该角色的业务功能。</p>
        {error && <div className="global-error compact">{error}</div>}
        <button className="primary-action" onClick={onLogout} type="button">返回登录页</button>
      </section>
    </main>
  );
}

function AdminContent(props: { activeSection: AdminSection; currentUser: User; stats: DashboardStats | null; properties: PropertyItem[]; units: UnitItem[]; leads: LeadItem[]; knowledgeFiles: KnowledgeFile[]; users: User[]; onRefresh: () => void; onUnitSaved: (draft: UnitDraft) => void; onUnitsSaved: (drafts: UnitDraft[]) => void }) {
  const { activeSection, currentUser, stats, properties, units, leads, knowledgeFiles, users, onRefresh, onUnitSaved, onUnitsSaved } = props;
  if (activeSection === "knowledge") return <KnowledgeManager user={currentUser} files={knowledgeFiles} onUploaded={onRefresh} />;
  if (activeSection === "users") return <UserManagement currentUser={currentUser} users={users} onChanged={onRefresh} />;
  if (activeSection === "property-upload") return <PropertyInventoryManager properties={properties} units={units} onUnitSaved={onUnitSaved} onUnitsSaved={onUnitsSaved} />;
  if (activeSection === "settings") return <SettingsPlaceholder />;
  return <Overview stats={stats} properties={properties} units={units} leads={leads} knowledgeFiles={knowledgeFiles} onUnitSaved={onUnitSaved} />;
}

function Overview({ stats, properties, units, leads, knowledgeFiles, onUnitSaved }: { stats: DashboardStats | null; properties: PropertyItem[]; units: UnitItem[]; leads: LeadItem[]; knowledgeFiles: KnowledgeFile[]; onUnitSaved: (draft: UnitDraft) => void }) {
  const recentFiles = knowledgeFiles.slice(0, 4);
  return (
    <section className="module-stack">
      <Metrics stats={stats} />
      <div className="overview-grid">
        <SinglePropertyBoard properties={properties} units={units} onUnitSaved={onUnitSaved} />
        <LeadBoard leads={leads.slice(0, 4)} />
      </div>
      <section className="panel overview-files">
        <div className="section-title"><span>最近资料</span><strong>房源文件入库状态</strong></div>
        <div className="activity-list">{recentFiles.map((file) => <article key={file.id}><strong>{file.original_filename}</strong><span className={`status ${file.status}`}>{file.status}</span></article>)}{recentFiles.length === 0 && <p className="muted-text">暂无上传记录</p>}</div>
      </section>
    </section>
  );
}

function getAureliaCrest(properties: PropertyItem[]): PropertyItem {
  return properties.find((property) => property.name === "奥瑞天境") ?? {
    id: properties[0]?.id ?? 1,
    name: "奥瑞天境",
    city: "上海",
    district: "核心区",
    address: "奥瑞天境项目销售中心",
    average_price: properties[0]?.average_price ?? 0,
    status: properties[0]?.status ?? "在售",
    tags: "高端改善,核心资产,统一房源池",
    description: "系统当前只维护奥瑞天境一个楼盘，房源资料在本页统一录入和编辑。",
  };
}

function statusText(status: string): string {
  const labels: Record<string, string> = { available: "可售", reserved: "认购", sold: "已售" };
  return labels[status] ?? status;
}

function createDraft(propertyId: number, unit?: UnitItem): UnitDraft {
  return {
    id: unit?.id,
    property_id: unit?.property_id ?? propertyId,
    building: unit?.building ?? "",
    room_no: unit?.room_no ?? "",
    layout: unit?.layout ?? "",
    area_sqm: unit ? String(unit.area_sqm) : "",
    total_price_wan: unit ? String(unit.total_price_wan) : "",
    status: unit?.status ?? "available",
    highlights: unit?.highlights ?? "",
  };
}

function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

function PaginationControls({ page, total, pageSize, onPageChange }: { page: number; total: number; pageSize: number; onPageChange: (page: number) => void }) {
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

function SinglePropertyBoard({ properties, units, onUnitSaved }: { properties: PropertyItem[]; units: UnitItem[]; onUnitSaved: (draft: UnitDraft) => void }) {
  const property = getAureliaCrest(properties);
  const propertyUnits = units.filter((unit) => unit.property_id === property.id || properties.length !== 1);
  const [detailUnit, setDetailUnit] = useState<UnitItem | null>(null);
  const [editingDraft, setEditingDraft] = useState<UnitDraft | null>(null);
  const [page, setPage] = useState(1);
  const totalPages = pageCount(propertyUnits.length, OVERVIEW_UNIT_PAGE_SIZE);
  const currentPage = Math.min(page, totalPages);
  const pagedUnits = propertyUnits.slice((currentPage - 1) * OVERVIEW_UNIT_PAGE_SIZE, currentPage * OVERVIEW_UNIT_PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function saveDraft(draft: UnitDraft): void {
    onUnitSaved(draft);
    setEditingDraft(null);
  }

  return (
    <section className="panel property-board">
      <div className="section-title"><span>唯一楼盘</span><strong>奥瑞天境房源资产池</strong></div>
      <article className="property-card featured-property aurelia-property-card">
        <div className="property-card-header">
          <div className="property-card-copy"><h3>{property.name}</h3><p>{property.description}</p></div>
          <span className="badge property-status-badge">{property.status}</span>
        </div>
        <dl className="property-facts">
          <div><dt>区域</dt><dd>{property.city} · {property.district}</dd></div>
          <div><dt>均价</dt><dd>{property.average_price ? `${property.average_price.toLocaleString()} 元/㎡` : "待录入"}</dd></div>
          <div><dt>地址</dt><dd>{property.address}</dd></div>
        </dl>
        <div className="unit-summary-bar property-unit-summary">
          <span><small>全部</small><strong>{propertyUnits.length}</strong></span>
          <span><small>可售</small><strong>{propertyUnits.filter((unit) => unit.status === "available").length}</strong></span>
          <button className="secondary-action" onClick={() => setEditingDraft(createDraft(property.id))} type="button">新增房源</button>
        </div>
        <div className="unit-list rich-unit-list">
          {pagedUnits.map((unit) => (
            <article className="unit-row unit-card-row" key={unit.id}>
              <div className="unit-main"><strong>{unit.building}-{unit.room_no}</strong><small>{unit.layout} / {unit.area_sqm}㎡</small></div>
              <div className="unit-price-status"><span className={`status ${unit.status}`}>{statusText(unit.status)}</span><em>{unit.total_price_wan}万</em></div>
              <div className="row-actions">
                <button className="text-action" onClick={() => setDetailUnit(unit)} type="button">查看详情</button>
                <button className="text-action" onClick={() => setEditingDraft(createDraft(property.id, unit))} type="button">修改</button>
              </div>
            </article>
          ))}
          {propertyUnits.length === 0 && <p className="muted-text">暂无房源，请在“房源资料上传”中手动录入。</p>}
        </div>
        {propertyUnits.length > OVERVIEW_UNIT_PAGE_SIZE && <PaginationControls page={currentPage} total={propertyUnits.length} pageSize={OVERVIEW_UNIT_PAGE_SIZE} onPageChange={setPage} />}
      </article>
      {detailUnit && <UnitDetailModal unit={detailUnit} onClose={() => setDetailUnit(null)} onEdit={() => { setEditingDraft(createDraft(property.id, detailUnit)); setDetailUnit(null); }} />}
      {editingDraft && <UnitEditorModal draft={editingDraft} onClose={() => setEditingDraft(null)} onSave={saveDraft} />}
    </section>
  );
}

function PropertyInventoryManager({ properties, units, onUnitSaved, onUnitsSaved }: { properties: PropertyItem[]; units: UnitItem[]; onUnitSaved: (draft: UnitDraft) => void; onUnitsSaved: (drafts: UnitDraft[]) => void }) {
  const property = getAureliaCrest(properties);
  const propertyUnits = units.filter((unit) => unit.property_id === property.id || properties.length !== 1);
  const [editingDraft, setEditingDraft] = useState<UnitDraft | null>(null);
  const [inventoryPage, setInventoryPage] = useState(1);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewDrafts, setPreviewDrafts] = useState<UnitDraft[]>([]);
  const [uploadMessage, setUploadMessage] = useState("");
  const inventoryPages = pageCount(propertyUnits.length, INVENTORY_PAGE_SIZE);
  const currentInventoryPage = Math.min(inventoryPage, inventoryPages);
  const previewPages = pageCount(previewDrafts.length, PREVIEW_PAGE_SIZE);
  const currentPreviewPage = Math.min(previewPage, previewPages);
  const pagedUnits = propertyUnits.slice((currentInventoryPage - 1) * INVENTORY_PAGE_SIZE, currentInventoryPage * INVENTORY_PAGE_SIZE);
  const pagedDrafts = previewDrafts.slice((currentPreviewPage - 1) * PREVIEW_PAGE_SIZE, currentPreviewPage * PREVIEW_PAGE_SIZE);

  useEffect(() => {
    if (inventoryPage > inventoryPages) setInventoryPage(inventoryPages);
  }, [inventoryPage, inventoryPages]);

  useEffect(() => {
    if (previewPage > previewPages) setPreviewPage(previewPages);
  }, [previewPage, previewPages]);

  function saveDraft(draft: UnitDraft): void {
    onUnitSaved(draft);
    setEditingDraft(null);
  }

  async function parseUpload(file: File | undefined): Promise<void> {
    if (!file) return;
    setUploadMessage("");
    const allowed = /\.(csv|tsv|txt)$/i.test(file.name);
    if (!allowed) {
      setUploadMessage("请上传 CSV、TSV 或 TXT 表格文件，并保持统一表头格式。");
      return;
    }
    try {
      const result = parsePropertyFileText(await file.text(), property.id);
      setPreviewDrafts(result.drafts);
      setPreviewPage(1);
      setUploadMessage(result.message);
    } catch (err) {
      setPreviewDrafts([]);
      setUploadMessage(err instanceof Error ? err.message : "文件解析失败，请检查格式。");
    }
  }

  function updatePreviewDraft(id: number | undefined, patch: Partial<UnitDraft>): void {
    setPreviewDrafts((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  function addPreviewDrafts(): void {
    const validDrafts = previewDrafts.filter((draft) => draft.building.trim() && draft.room_no.trim() && draft.layout.trim() && draft.area_sqm.trim() && draft.total_price_wan.trim());
    if (!validDrafts.length) {
      setUploadMessage("预览中没有可添加的有效房源，请先补齐楼栋、房号、户型、面积和总价。");
      return;
    }
    onUnitsSaved(validDrafts);
    setPreviewDrafts([]);
    setUploadMessage(`已添加 ${validDrafts.length} 条房源，总览看板已同步更新。`);
  }

  return (
    <section className="module-stack">
      <div className="module-heading"><div><p>房源资料上传</p><h2>上传统一格式文件，解析后校对并添加房源</h2></div><button className="primary-action" onClick={() => setEditingDraft(createDraft(property.id))} type="button">手动新增房源</button></div>
      <section className="property-upload-panel">
        <label className="upload-zone property-file-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void parseUpload(event.dataTransfer.files[0]); }}>
          <input accept=".csv,.tsv,.txt" onChange={(event) => void parseUpload(event.target.files?.[0])} type="file" />
          <strong>上传房源表</strong>
          <span>支持 CSV、TSV、TXT。表头必须保持一致：楼栋、房号、户型、面积、总价、状态，可选亮点。</span>
        </label>
        {uploadMessage && <p className="upload-message">{uploadMessage}</p>}
      </section>
      {previewDrafts.length > 0 && (
        <section className="table-card property-import-card">
          <div className="table-toolbar preview-toolbar">
            <div><strong>解析预输入房源</strong><small>管理员可直接在预览表中修改，确认无误后再添加到正式房源列表。</small></div>
            <button className="primary-action" onClick={addPreviewDrafts} type="button">添加到房源</button>
          </div>
          <table>
            <thead><tr><th>楼盘</th><th>楼栋</th><th>房号</th><th>户型</th><th>面积㎡</th><th>总价万</th><th>状态</th><th>亮点</th></tr></thead>
            <tbody>
              {pagedDrafts.map((draft) => (
                <tr className="editable-row" key={draft.id}>
                  <td><strong>{property.name}</strong></td>
                  <td><input value={draft.building} onChange={(event) => updatePreviewDraft(draft.id, { building: event.target.value })} /></td>
                  <td><input value={draft.room_no} onChange={(event) => updatePreviewDraft(draft.id, { room_no: event.target.value })} /></td>
                  <td><input value={draft.layout} onChange={(event) => updatePreviewDraft(draft.id, { layout: event.target.value })} /></td>
                  <td><input value={draft.area_sqm} onChange={(event) => updatePreviewDraft(draft.id, { area_sqm: event.target.value })} inputMode="decimal" /></td>
                  <td><input value={draft.total_price_wan} onChange={(event) => updatePreviewDraft(draft.id, { total_price_wan: event.target.value })} inputMode="decimal" /></td>
                  <td><select value={draft.status} onChange={(event) => updatePreviewDraft(draft.id, { status: event.target.value })}><option value="available">可售</option><option value="reserved">认购</option><option value="sold">已售</option></select></td>
                  <td><input value={draft.highlights} onChange={(event) => updatePreviewDraft(draft.id, { highlights: event.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={currentPreviewPage} total={previewDrafts.length} pageSize={PREVIEW_PAGE_SIZE} onPageChange={setPreviewPage} />
        </section>
      )}
      <section className="table-card property-import-card">
        <div className="table-toolbar inventory-toolbar">
          <div><strong>已有结构化房源</strong><small>新增或修改后会立即同步总览看板和可售房源指标。</small></div>
        </div>
        <table>
          <thead><tr><th>楼盘</th><th>楼栋房号</th><th>户型</th><th>面积㎡</th><th>总价万</th><th>状态</th><th>亮点</th><th>操作</th></tr></thead>
          <tbody>
            {pagedUnits.map((unit) => (
              <tr key={unit.id}>
                <td><strong>{property.name}</strong><small>{property.city} · {property.district}</small></td>
                <td>{unit.building}-{unit.room_no}</td>
                <td>{unit.layout}</td>
                <td>{unit.area_sqm}</td>
                <td>{unit.total_price_wan}</td>
                <td><span className={`status ${unit.status}`}>{statusText(unit.status)}</span></td>
                <td>{unit.highlights || "-"}</td>
                <td><button className="text-action" onClick={() => setEditingDraft(createDraft(property.id, unit))} type="button">编辑</button></td>
              </tr>
            ))}
            {propertyUnits.length === 0 && <tr><td colSpan={8} className="empty-cell">暂无房源，可点击新增房源手动录入。</td></tr>}
          </tbody>
        </table>
        <PaginationControls page={currentInventoryPage} total={propertyUnits.length} pageSize={INVENTORY_PAGE_SIZE} onPageChange={setInventoryPage} />
      </section>
      {editingDraft && <UnitEditorModal draft={editingDraft} onClose={() => setEditingDraft(null)} onSave={saveDraft} />}
    </section>
  );
}

function UnitDetailModal({ unit, onClose, onEdit }: { unit: UnitItem; onClose: () => void; onEdit: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal-card unit-detail-modal" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
        <div className="form-heading"><p>房源详情</p><h2>{unit.building}-{unit.room_no}</h2></div>
        <dl>
          <div><dt>户型</dt><dd>{unit.layout}</dd></div>
          <div><dt>面积</dt><dd>{unit.area_sqm}㎡</dd></div>
          <div><dt>总价</dt><dd>{unit.total_price_wan}万</dd></div>
          <div><dt>状态</dt><dd>{statusText(unit.status)}</dd></div>
          <div><dt>亮点</dt><dd>{unit.highlights || "待补充"}</dd></div>
        </dl>
        <div className="form-actions"><button className="secondary-action" onClick={onClose} type="button">关闭</button><button className="primary-action" onClick={onEdit} type="button">修改房源</button></div>
      </section>
    </div>
  );
}

function UnitEditorModal({ draft, onClose, onSave }: { draft: UnitDraft; onClose: () => void; onSave: (draft: UnitDraft) => void }) {
  const [form, setForm] = useState<UnitDraft>(draft);
  function update(patch: Partial<UnitDraft>): void {
    setForm((value) => ({ ...value, ...patch }));
  }
  function submit(event: React.FormEvent): void {
    event.preventDefault();
    onSave(form);
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal-card" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
        <form onSubmit={submit}>
          <div className="form-heading"><p>{form.id ? "编辑房源" : "新增房源"}</p><h2>奥瑞天境房源资料</h2></div>
          <div className="form-grid two-columns">
            <label><span>楼栋</span><input value={form.building} onChange={(event) => update({ building: event.target.value })} placeholder="1栋" required /></label>
            <label><span>房号</span><input value={form.room_no} onChange={(event) => update({ room_no: event.target.value })} placeholder="1201" required /></label>
            <label><span>户型</span><input value={form.layout} onChange={(event) => update({ layout: event.target.value })} placeholder="三房两厅" required /></label>
            <label><span>面积㎡</span><input value={form.area_sqm} onChange={(event) => update({ area_sqm: event.target.value })} inputMode="decimal" placeholder="128" required /></label>
            <label><span>总价万</span><input value={form.total_price_wan} onChange={(event) => update({ total_price_wan: event.target.value })} inputMode="decimal" placeholder="870" required /></label>
            <label><span>状态</span><select value={form.status} onChange={(event) => update({ status: event.target.value })}><option value="available">可售</option><option value="reserved">认购</option><option value="sold">已售</option></select></label>
          </div>
          <label><span>亮点</span><textarea value={form.highlights} onChange={(event) => update({ highlights: event.target.value })} placeholder="南向景观，适合改善客户" rows={3} /></label>
          <div className="form-actions"><button className="secondary-action" onClick={onClose} type="button">取消</button><button className="primary-action" type="submit">保存房源</button></div>
        </form>
      </section>
    </div>
  );
}

function UserManagement({ currentUser, users, onChanged }: { currentUser: User; users: User[]; onChanged: () => void }) {
  const emptyForm: UserCreateInput = { username: "", display_name: "", role: "sales", password: "", is_active: true };
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "all">("all");
  const [form, setForm] = useState<UserCreateInput>(emptyForm);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | "delete" | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [message, setMessage] = useState("");

  const filteredUsers = useMemo(() => users.filter((item) => {
    const matchedText = `${item.username} ${item.display_name}`.toLowerCase().includes(query.toLowerCase());
    return matchedText && (roleFilter === "all" || item.role === roleFilter);
  }), [query, roleFilter, users]);

  async function createAccount(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMessage("");
    try {
      await api.createUser(currentUser.id, form);
      setForm(emptyForm);
      setModalMode(null);
      setMessage("用户已新增");
      onChanged();
    } catch (err) { setMessage(parseError(err, "新增失败")); }
  }

  async function saveEdit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!editing) return;
    setMessage("");
    try {
      await api.updateUser(currentUser.id, editing.id, { display_name: editing.display_name, role: editing.role, is_active: editing.is_active });
      if (resetPassword.trim()) await api.resetUserPassword(currentUser.id, editing.id, resetPassword.trim());
      setEditing(null);
      setResetPassword("");
      setModalMode(null);
      setMessage("用户已更新");
      onChanged();
    } catch (err) { setMessage(parseError(err, "更新失败")); }
  }

  async function deleteAccount(): Promise<void> {
    if (!deleting) return;
    setMessage("");
    try {
      await api.deleteUser(currentUser.id, deleting.id);
      setDeleting(null);
      setModalMode(null);
      setMessage("用户已删除");
      onChanged();
    } catch (err) { setMessage(parseError(err, "删除失败")); }
  }

  function openCreate(): void {
    setForm(emptyForm);
    setEditing(null);
    setDeleting(null);
    setResetPassword("");
    setMessage("");
    setModalMode("create");
  }

  function openEdit(user: User): void {
    setEditing(user);
    setDeleting(null);
    setResetPassword("");
    setMessage("");
    setModalMode("edit");
  }

  function openDelete(user: User): void {
    setDeleting(user);
    setEditing(null);
    setMessage("");
    setModalMode("delete");
  }

  function closeModal(): void {
    setModalMode(null);
    setEditing(null);
    setDeleting(null);
    setResetPassword("");
  }

  return (
    <section className="user-module">
      <div className="table-card user-table">
        <div className="table-toolbar user-toolbar">
          <div className="toolbar-copy"><strong>用户账号</strong><small>查询、筛选、新增、编辑和删除统一在弹窗内完成。</small></div>
          <input placeholder="搜索账号或姓名" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as Role | "all")}><option value="all">全部角色</option><option value="admin">管理员</option><option value="sales">销售</option><option value="customer">客户</option></select>
          <button className="primary-action" onClick={openCreate} type="button">新增用户</button>
        </div>
        <table>
          <thead><tr><th>用户</th><th>角色</th><th>状态</th><th>更新</th><th>操作</th></tr></thead>
          <tbody>{filteredUsers.map((item) => <tr key={item.id}><td><strong>{item.display_name}</strong><small>{item.username}</small></td><td><span className={`role-label ${item.role}`}>{roleLabels[item.role]}</span></td><td><span className={item.is_active ? "state-label on" : "state-label off"}>{item.is_active ? "启用" : "禁用"}</span></td><td>{item.updated_at || "-"}</td><td><div className="row-actions"><button className="text-action" onClick={() => openEdit(item)} type="button">编辑</button><button className="text-action danger" disabled={item.id === currentUser.id} onClick={() => openDelete(item)} type="button">删除</button></div></td></tr>)}{filteredUsers.length === 0 && <tr><td colSpan={5} className="empty-cell">没有匹配用户</td></tr>}</tbody>
        </table>
      </div>
      {message && <p className="upload-message">{message}</p>}
      {modalMode && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeModal}>
          <section className="modal-card" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
            {modalMode === "delete" && deleting ? (
              <div className="delete-confirm">
                <div className="form-heading"><p>删除用户</p><h2>{deleting.display_name}</h2></div>
                <p>确认删除账号 {deleting.username}？该操作会从用户列表移除账号，已有业务记录不会被修改。</p>
                {message && <p className="upload-message">{message}</p>}
                <div className="form-actions"><button className="secondary-action" onClick={closeModal} type="button">取消</button><button className="primary-action danger-action" onClick={() => void deleteAccount()} type="button">确认删除</button></div>
              </div>
            ) : (
              <form onSubmit={modalMode === "edit" ? saveEdit : createAccount}>
                <div className="form-heading"><p>{modalMode === "edit" ? "编辑用户" : "新增用户"}</p><h2>{modalMode === "edit" ? editing?.username : "创建后台账号"}</h2></div>
                {modalMode === "create" && <label><span>账号</span><input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} required /></label>}
                <label><span>显示名称</span><input value={editing ? editing.display_name : form.display_name} onChange={(event) => editing ? setEditing({ ...editing, display_name: event.target.value }) : setForm({ ...form, display_name: event.target.value })} required /></label>
                <label><span>角色</span><select value={editing ? editing.role : form.role} onChange={(event) => editing ? setEditing({ ...editing, role: event.target.value as Role }) : setForm({ ...form, role: event.target.value as Role })}><option value="admin">管理员</option><option value="sales">销售</option><option value="customer">客户</option></select></label>
                <label className="check-row"><input checked={editing ? editing.is_active : form.is_active} onChange={(event) => editing ? setEditing({ ...editing, is_active: event.target.checked }) : setForm({ ...form, is_active: event.target.checked })} type="checkbox" /><span>账号启用</span></label>
                {modalMode === "create" && <label><span>初始密码</span><input value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={6} required type="password" /></label>}
                {modalMode === "edit" && <label><span>重置密码</span><input value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} minLength={6} placeholder="不填写则不修改" type="password" /></label>}
                {message && <p className="upload-message">{message}</p>}
                <div className="form-actions"><button className="secondary-action" onClick={closeModal} type="button">取消</button><button className="primary-action" type="submit">{modalMode === "edit" ? "保存修改" : "新增用户"}</button></div>
              </form>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function SettingsPlaceholder() {
  return <section className="placeholder-panel"><p>系统设置</p><h2>配置中心</h2><span>后续会在这里管理 RAG 阈值、Top K、Prompt 版本、模型配置和默认线索分配规则。</span></section>;
}
