import { useState } from "react";
import { api } from "../lib/api";
import type { ChatResponse, User } from "../lib/types";

interface AiChatProps { user: User | null; }
const examples = ["总价300万以内有什么推荐？", "这个楼盘适合刚需客户吗？", "附近有哪些交通和商业配套？"];

export function AiChat({ user }: AiChatProps) {
  const [question, setQuestion] = useState(examples[0]);
  const [answer, setAnswer] = useState<ChatResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function askAi(): Promise<void> {
    if (!user || !question.trim()) return;
    setLoading(true);
    setError("");
    try { setAnswer(await api.chat(user.id, question.trim())); }
    catch (err) { setError(err instanceof Error ? err.message : "AI 请求失败"); }
    finally { setLoading(false); }
  }

  return (
    <section className="panel ai-panel">
      <div className="section-title"><span>AI 智能销售</span><strong>基于知识库回答，证据不足会拒答</strong></div>
      <div className="example-row">{examples.map((item) => <button key={item} onClick={() => setQuestion(item)} type="button">{item}</button>)}</div>
      <label className="chat-input"><span>客户问题</span><textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={4} /></label>
      <button className="primary-action" disabled={!user || loading} onClick={askAi} type="button">{loading ? "生成中..." : "询问 AI 销售"}</button>
      {error && <p className="error-text">{error}</p>}
      {answer && (
        <div className="answer-box">
          <div className="answer-meta"><span>{answer.refused ? "已拒答" : "已回答"}</span><span>意图：{answer.intent.name}</span><span>校验：{answer.validation_status}</span></div>
          <p>{answer.answer}</p>
          {answer.sources.length > 0 && <div className="sources">{answer.sources.map((source) => <article key={source.source}><strong>{source.source}</strong><small>{source.summary}</small></article>)}</div>}
        </div>
      )}
    </section>
  );
}

