import type { LeadItem } from "../lib/types";

interface LeadBoardProps { leads: LeadItem[]; }

export function LeadBoard({ leads }: LeadBoardProps) {
  return (
    <section className="panel">
      <div className="section-title"><span>销售工作台</span><strong>线索和跟进优先级</strong></div>
      <div className="lead-list">
        {leads.map((lead) => (
          <article className="lead-card" key={lead.id}>
            <div><h3>{lead.customer_name}</h3><p>{lead.preferred_area || "不限区域"} · {lead.budget_min_wan ?? "-"}-{lead.budget_max_wan ?? "-"} 万</p></div>
            <span className={`intent ${lead.intent_level}`}>{lead.intent_level}</span>
            <small>{lead.status}</small>
          </article>
        ))}
      </div>
    </section>
  );
}

