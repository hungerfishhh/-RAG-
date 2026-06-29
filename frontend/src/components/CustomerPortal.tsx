import { useEffect, useMemo, useState } from "react";
import { AiChat } from "./AiChat";
import { api } from "../lib/api";
import type { LeadCreateInput, PropertyItem, UnitItem, User } from "../lib/types";

type CustomerSection = "overview" | "units" | "ai" | "inquiry";
type InquiryForm = {
  customer_name: string;
  phone: string;
  budget_min_wan: string;
  budget_max_wan: string;
  preferred_area: string;
  intent_level: "low" | "medium" | "high";
};

const CUSTOMER_PAGE_SIZE = 6;
const customerNav: Array<{ id: CustomerSection; label: string; description: string }> = [
  { id: "overview", label: "项目总览", description: "奥瑞天境楼盘概览" },
  { id: "units", label: "房源列表", description: "筛选可售房源" },
  { id: "ai", label: "AI 咨询", description: "咨询楼盘与购房问题" },
  { id: "inquiry", label: "留资咨询", description: "提交购房意向" },
];

const statusLabels: Record<string, string> = { available: "可售", reserved: "已预留", sold: "已售" };
const intentLabels: Record<InquiryForm["intent_level"], string> = { high: "高", medium: "中", low: "低" };

function getPrimaryProperty(properties: PropertyItem[]): PropertyItem {
  return properties[0] ?? {
    id: 1,
    name: "奥瑞天境",
    city: "上海",
    district: "核心板块",
    address: "奥瑞天境售楼处",
    average_price: 68000,
    status: "在售",
    tags: "高端改善,核心资产,统一房源",
    description: "浏览奥瑞天境房源，向 AI 咨询购房问题，并提交意向由销售跟进。",
  };
}

function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

function parseOptionalNumber(value: string): number | null {
  const parsed = Number(value);
  return value.trim() && !Number.isNaN(parsed) ? parsed : null;
}

function makeInquiryForm(user: User, unit?: UnitItem | null): InquiryForm {
  const unitText = unit ? `${unit.building}-${unit.room_no} ${unit.layout}` : "";
  return {
    customer_name: user.display_name || "",
    phone: "",
    budget_min_wan: "",
    budget_max_wan: unit ? String(unit.total_price_wan) : "",
    preferred_area: unitText,
    intent_level: unit ? "high" : "medium",
  };
}

export function CustomerPortal(props: {
  user: User;
  onLogout: () => void;
  error: string;
  properties: PropertyItem[];
  units: UnitItem[];
  onRefresh: () => void;
}) {
  const { user, onLogout, error, properties, units, onRefresh } = props;
  const [activeSection, setActiveSection] = useState<CustomerSection>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<UnitItem | null>(null);
  const [inquirySeed, setInquirySeed] = useState<UnitItem | null>(null);
  const property = getPrimaryProperty(properties);
  const propertyUnits = units.filter((unit) => unit.property_id === property.id || properties.length <= 1);
  const availableCount = propertyUnits.filter((unit) => unit.status === "available").length;
  const activeNav = customerNav.find((item) => item.id === activeSection) ?? customerNav[0];

  function openInquiry(unit?: UnitItem): void {
    setSelectedUnit(null);
    setInquirySeed(unit ?? null);
    setActiveSection("inquiry");
  }

  return (
    <main className={sidebarCollapsed ? "admin-shell customer-shell sidebar-collapsed" : "admin-shell customer-shell"}>
      <aside className="sidebar">
        <div className="brand-block">
          <img src="/aurelia-skyline-icon.png" alt="奥瑞天境品牌" />
          <div className="brand-copy"><strong>Aurelia Skyline</strong><span>客户门户</span></div>
        </div>
        <div className="current-user"><span>{user.display_name.slice(0, 1)}</span><div><strong>{user.display_name}</strong><small>客户 / {user.username}</small></div></div>
        <nav className="side-nav">
          {customerNav.map((item) => <button className={activeSection === item.id ? "active" : ""} key={item.id} onClick={() => setActiveSection(item.id)} type="button"><strong>{item.label}</strong><small>{item.description}</small></button>)}
        </nav>
        <button className="logout-button" onClick={onLogout} type="button">退出登录</button>
      </aside>
      <section className="admin-main">
        <header className="topbar">
          <div><p>{activeNav.label}</p><h1>{activeNav.description}</h1></div>
          <div className="topbar-actions">
            <button className="sidebar-toggle" onClick={() => setSidebarCollapsed((value) => !value)} type="button">{sidebarCollapsed ? "展开侧栏" : "收起侧栏"}</button>
            <span>奥瑞天境客户端</span>
            <button onClick={onRefresh} type="button">刷新数据</button>
          </div>
        </header>
        {error && <div className="global-error">{error}</div>}
        <div className="content-transition" key={activeSection}>
          {activeSection === "overview" && <CustomerOverview property={property} units={propertyUnits} availableCount={availableCount} onOpenInquiry={openInquiry} onViewUnits={() => setActiveSection("units")} />}
          {activeSection === "units" && <CustomerUnits property={property} units={propertyUnits} onSelect={setSelectedUnit} onOpenInquiry={openInquiry} />}
          {activeSection === "ai" && <AiChat user={user} />}
          {activeSection === "inquiry" && <CustomerInquiry user={user} seedUnit={inquirySeed} onSubmitted={() => setInquirySeed(null)} />}
        </div>
      </section>
      {selectedUnit && <CustomerUnitModal unit={selectedUnit} property={property} onClose={() => setSelectedUnit(null)} onOpenInquiry={() => openInquiry(selectedUnit)} />}
    </main>
  );
}

function CustomerOverview({ property, units, availableCount, onOpenInquiry, onViewUnits }: { property: PropertyItem; units: UnitItem[]; availableCount: number; onOpenInquiry: () => void; onViewUnits: () => void }) {
  const tags = property.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  const lowestPrice = units.length ? Math.min(...units.map((unit) => unit.total_price_wan)) : 0;
  return (
    <section className="module-stack customer-overview">
      <section className="panel customer-hero-panel">
        <div>
          <p>客户门户</p>
          <h2>{property.name}</h2>
          <span>{property.description}</span>
          <div className="customer-tag-row">{tags.map((tag) => <em key={tag}>{tag}</em>)}</div>
        </div>
        <div className="customer-hero-actions">
          <button className="primary-action" onClick={onViewUnits} type="button">浏览房源</button>
          <button className="secondary-action" onClick={onOpenInquiry} type="button">预约咨询</button>
        </div>
      </section>
      <section className="customer-metric-grid">
        <article className="metric-card"><span>楼盘状态</span><strong>{property.status}</strong><small>{property.city} / {property.district}</small></article>
        <article className="metric-card"><span>参考均价</span><strong>{property.average_price.toLocaleString()}</strong><small>元/平方米</small></article>
        <article className="metric-card"><span>可售套数</span><strong>{availableCount}</strong><small>当前库存</small></article>
        <article className="metric-card"><span>起步总价</span><strong>{lowestPrice || "待确认"}</strong><small>{lowestPrice ? "万元" : "暂无房源"}</small></article>
      </section>
      <section className="panel customer-info-panel">
        <div className="section-title"><span>楼盘信息</span><strong>购房亮点</strong></div>
        <dl>
          <div><dt>项目地址</dt><dd>{property.address}</dd></div>
          <div><dt>房源库存</dt><dd>{units.length} 套结构化房源</dd></div>
          <div><dt>服务流程</dt><dd>AI 预咨询 + 销售顾问跟进</dd></div>
        </dl>
      </section>
    </section>
  );
}

function CustomerUnits({ property, units, onSelect, onOpenInquiry }: { property: PropertyItem; units: UnitItem[]; onSelect: (unit: UnitItem) => void; onOpenInquiry: (unit: UnitItem) => void }) {
  const [layout, setLayout] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [status, setStatus] = useState("available");
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => units.filter((unit) => {
    const budget = Number(maxBudget);
    const matchedLayout = !layout.trim() || unit.layout.includes(layout.trim());
    const matchedBudget = !maxBudget.trim() || (!Number.isNaN(budget) && unit.total_price_wan <= budget);
    const matchedStatus = status === "all" || unit.status === status;
    return matchedLayout && matchedBudget && matchedStatus;
  }), [layout, maxBudget, status, units]);
  const totalPages = pageCount(filtered.length, CUSTOMER_PAGE_SIZE);
  const currentPage = Math.min(page, totalPages);
  const pagedUnits = filtered.slice((currentPage - 1) * CUSTOMER_PAGE_SIZE, currentPage * CUSTOMER_PAGE_SIZE);

  useEffect(() => { setPage(1); }, [layout, maxBudget, status]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  return (
    <section className="module-stack">
      <section className="panel customer-filter-panel">
        <div className="section-title"><span>房源筛选</span><strong>{property.name} 房源库存</strong></div>
        <div className="customer-filter-grid">
          <label><span>户型关键词</span><input value={layout} onChange={(event) => setLayout(event.target.value)} placeholder="三房、四房" /></label>
          <label><span>最高预算（万元）</span><input value={maxBudget} onChange={(event) => setMaxBudget(event.target.value)} inputMode="decimal" placeholder="例如：1000" /></label>
          <label><span>销售状态</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="available">仅看可售</option><option value="reserved">已预留</option><option value="sold">已售</option><option value="all">全部</option></select></label>
        </div>
      </section>
      <section className="customer-unit-grid">
        {pagedUnits.map((unit) => <CustomerUnitCard unit={unit} key={unit.id} onSelect={() => onSelect(unit)} onOpenInquiry={() => onOpenInquiry(unit)} />)}
        {filtered.length === 0 && <div className="panel customer-empty-panel">当前筛选条件下暂无房源，请调整户型、预算或状态。</div>}
      </section>
      <CustomerPagination page={currentPage} total={filtered.length} pageSize={CUSTOMER_PAGE_SIZE} onPageChange={setPage} />
    </section>
  );
}

function CustomerUnitCard({ unit, onSelect, onOpenInquiry }: { unit: UnitItem; onSelect: () => void; onOpenInquiry: () => void }) {
  return (
    <article className="panel customer-unit-card">
      <div className="customer-unit-head"><div><span>{unit.building}-{unit.room_no}</span><h3>{unit.layout}</h3></div><strong>{unit.total_price_wan} 万</strong></div>
      <dl>
        <div><dt>建筑面积</dt><dd>{unit.area_sqm} 平方米</dd></div>
        <div><dt>状态</dt><dd><span className={`status ${unit.status}`}>{statusLabels[unit.status] ?? unit.status}</span></dd></div>
      </dl>
      <p>{unit.highlights || "暂无更多亮点"}</p>
      <div className="customer-card-actions"><button className="secondary-action" onClick={onSelect} type="button">查看详情</button><button className="primary-action" onClick={onOpenInquiry} type="button">咨询此房源</button></div>
    </article>
  );
}

function CustomerInquiry({ user, seedUnit, onSubmitted }: { user: User; seedUnit: UnitItem | null; onSubmitted: () => void }) {
  const [form, setForm] = useState<InquiryForm>(() => makeInquiryForm(user, seedUnit));
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { setForm(makeInquiryForm(user, seedUnit)); }, [seedUnit, user]);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    const unitText = seedUnit ? `意向房源：${seedUnit.building}-${seedUnit.room_no} ${seedUnit.layout}` : "";
    const preferredArea = [form.preferred_area.trim(), unitText].filter(Boolean).join("; ");
    const payload: LeadCreateInput = {
      customer_name: form.customer_name.trim(),
      phone: form.phone.trim(),
      budget_min_wan: parseOptionalNumber(form.budget_min_wan),
      budget_max_wan: parseOptionalNumber(form.budget_max_wan),
      preferred_area: preferredArea,
      intent_level: form.intent_level,
      assigned_sales_id: null,
      status: "new",
    };
    try {
      await api.createCustomerInquiry(user.id, payload);
      setMessage("意向已提交，销售顾问可在线索看板中继续跟进。");
      setForm(makeInquiryForm(user, null));
      onSubmitted();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "意向提交失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel customer-inquiry-panel">
      <div className="section-title"><span>留资咨询</span><strong>留下购房意向</strong></div>
      <form onSubmit={(event) => void submit(event)}>
        <div className="form-grid two-columns">
          <label><span>姓名</span><input value={form.customer_name} onChange={(event) => setForm({ ...form, customer_name: event.target.value })} required /></label>
          <label><span>电话</span><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="请输入手机号" required /></label>
          <label><span>最低预算（万元）</span><input value={form.budget_min_wan} onChange={(event) => setForm({ ...form, budget_min_wan: event.target.value })} inputMode="decimal" /></label>
          <label><span>最高预算（万元）</span><input value={form.budget_max_wan} onChange={(event) => setForm({ ...form, budget_max_wan: event.target.value })} inputMode="decimal" /></label>
          <label><span>偏好 / 意向房源</span><input value={form.preferred_area} onChange={(event) => setForm({ ...form, preferred_area: event.target.value })} placeholder="例如：高楼层、南向" /></label>
          <label><span>意向等级</span><select value={form.intent_level} onChange={(event) => setForm({ ...form, intent_level: event.target.value as InquiryForm["intent_level"] })}>{Object.entries(intentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        {seedUnit && <p className="customer-seed-note">已选房源：{seedUnit.building}-{seedUnit.room_no} / {seedUnit.layout} / {seedUnit.total_price_wan} 万</p>}
        {message && <p className="upload-message">{message}</p>}
        <div className="form-actions"><button className="primary-action" disabled={submitting || !form.customer_name.trim() || !form.phone.trim()} type="submit">{submitting ? "提交中..." : "提交意向"}</button></div>
      </form>
    </section>
  );
}

function CustomerUnitModal({ unit, property, onClose, onOpenInquiry }: { unit: UnitItem; property: PropertyItem; onClose: () => void; onOpenInquiry: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal-card customer-unit-modal" aria-modal="true" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
        <div className="form-heading"><p>{property.name}</p><h2>{unit.building}-{unit.room_no}</h2></div>
        <dl>
          <div><dt>户型</dt><dd>{unit.layout}</dd></div>
          <div><dt>建筑面积</dt><dd>{unit.area_sqm} 平方米</dd></div>
          <div><dt>总价</dt><dd>{unit.total_price_wan} 万</dd></div>
          <div><dt>状态</dt><dd>{statusLabels[unit.status] ?? unit.status}</dd></div>
          <div><dt>亮点</dt><dd>{unit.highlights || "待确认"}</dd></div>
        </dl>
        <div className="form-actions"><button className="secondary-action" onClick={onClose} type="button">关闭</button><button className="primary-action" onClick={onOpenInquiry} type="button">咨询此房源</button></div>
      </section>
    </div>
  );
}

function CustomerPagination({ page, total, pageSize, onPageChange }: { page: number; total: number; pageSize: number; onPageChange: (page: number) => void }) {
  const totalPages = pageCount(total, pageSize);
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div className="pagination-bar customer-pagination">
      <span>{total === 0 ? "暂无房源" : `${start}-${end} / ${total}`}</span>
      <div>
        <button className="text-action" disabled={page <= 1} onClick={() => onPageChange(page - 1)} type="button">上一页</button>
        <strong>{page} / {totalPages}</strong>
        <button className="text-action" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} type="button">下一页</button>
      </div>
    </div>
  );
}
