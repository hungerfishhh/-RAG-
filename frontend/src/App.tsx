import { useCallback, useEffect, useState } from "react";
import { AiChat } from "./components/AiChat";
import { KnowledgeManager } from "./components/KnowledgeManager";
import { LeadBoard } from "./components/LeadBoard";
import { Metrics } from "./components/Metrics";
import { PropertyBoard } from "./components/PropertyBoard";
import { RoleSwitcher } from "./components/RoleSwitcher";
import { api } from "./lib/api";
import type { DashboardStats, KnowledgeFile, LeadItem, PropertyItem, UnitItem, User } from "./lib/types";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [knowledgeFiles, setKnowledgeFiles] = useState<KnowledgeFile[]>([]);
  const [error, setError] = useState("");

  const login = useCallback(async (username: string): Promise<void> => {
    setError("");
    try { setUser((await api.login(username)).user); }
    catch (err) { setError(err instanceof Error ? err.message : "登录失败"); }
  }, []);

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
    } catch (err) { setError(err instanceof Error ? err.message : "数据加载失败"); }
  }, []);

  useEffect(() => { void login("admin"); }, [login]);
  useEffect(() => { if (user) void refreshData(user); }, [refreshData, user]);
  const canManage = user?.role === "admin" || user?.role === "sales";

  return (
    <main className="app-shell">
      <header className="hero">
        <nav><strong>RealEstateRAGSales</strong><span>{user ? `${user.display_name} · ${user.role}` : "未登录"}</span></nav>
        <section className="hero-content">
          <div><p className="eyebrow">AI 房地产销售系统</p><h1>让楼盘、房源、客户线索和 RAG 智能销售在一个系统里工作</h1><p>管理员维护资料，销售跟进客户，客户咨询 AI。知识库文件入表后自动解析并更新 RAG，资料不足时明确拒答。</p></div>
          <RoleSwitcher currentUser={user} onLogin={login} />
        </section>
      </header>
      {error && <div className="global-error">{error}</div>}
      <Metrics stats={stats} />
      <div className="workspace-grid">
        <PropertyBoard properties={properties} units={units} />
        <AiChat user={user} />
        {canManage && <LeadBoard leads={leads} />}
        {canManage && <KnowledgeManager user={user} files={knowledgeFiles} onUploaded={() => user && void refreshData(user)} />}
      </div>
    </main>
  );
}
