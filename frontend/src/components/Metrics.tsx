import type { DashboardStats } from "../lib/types";

interface MetricsProps { stats: DashboardStats | null; }
const metrics = [
  { key: "property_count", label: "楼盘", suffix: "个" },
  { key: "available_unit_count", label: "可售房源", suffix: "套" },
  { key: "lead_count", label: "客户线索", suffix: "条" },
  { key: "indexed_file_count", label: "已入库资料", suffix: "份" },
] as const;

export function Metrics({ stats }: MetricsProps) {
  return (
    <section className="metrics" aria-label="系统指标">
      {metrics.map((metric) => (
        <article className="metric-card" key={metric.key}>
          <span>{metric.label}</span>
          <strong>{stats ? stats[metric.key] : "-"}</strong>
          <small>{metric.suffix}</small>
        </article>
      ))}
    </section>
  );
}

