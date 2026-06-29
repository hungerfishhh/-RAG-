import { useState } from "react";
import { api } from "../lib/api";
import type { FormEvent } from "react";
import type { User } from "../lib/types";

interface AiChatProps { user: User | null; }
const examples = ["总价 300 万以内有什么推荐？", "这个楼盘适合刚需客户吗？", "附近有哪些交通和商业配套？"];
type ChatMessage = { id: number; role: "user" | "assistant"; content: string; refused?: boolean };

export function AiChat({ user }: AiChatProps) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function askAi(event?: FormEvent): Promise<void> {
    event?.preventDefault();
    if (!user || !question.trim()) return;
    const nextQuestion = question.trim();
    const createdAt = Date.now();
    setMessages((items) => [...items, { id: createdAt, role: "user", content: nextQuestion }]);
    setQuestion("");
    setLoading(true);
    setError("");
    try {
      const result = await api.chat(user.id, nextQuestion);
      setMessages((items) => [...items, { id: createdAt + 1, role: "assistant", content: result.answer, refused: result.refused }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI 请求失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel ai-panel sales-chat-panel">
      <div className="section-title"><span>AI 智能顾问</span><strong>客户问答</strong></div>
      <div className="chat-scroll-area">
        {messages.length === 0 && <div className="chat-empty-space" aria-label="聊天内容为空" />}
        {messages.map((message) => (
          <article className={`chat-message ${message.role}`} key={message.id}>
            <strong>{message.role === "user" ? "客户问题" : message.refused ? "AI 拒答" : "AI 回答"}</strong>
            <p>{message.content}</p>
          </article>
        ))}
        {loading && <article className="chat-message assistant"><strong>AI 回答</strong><p>正在生成...</p></article>}
      </div>
      <div className="example-row">{examples.map((item) => <button key={item} onClick={() => setQuestion(item)} type="button">{item}</button>)}</div>
      <form className="chat-compose" onSubmit={(event) => void askAi(event)}>
        <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="输入客户问题" />
        <button className="primary-action" disabled={!user || loading || !question.trim()} type="submit">{loading ? "生成中..." : "发送"}</button>
      </form>
      {error && <p className="error-text">{error}</p>}
    </section>
  );
}
