import { useMemo, useState } from "react";
import { api } from "../lib/api";
import type { KnowledgeFile, User } from "../lib/types";

interface KnowledgeManagerProps { user: User | null; files: KnowledgeFile[]; onUploaded: () => void; title?: string; description?: string; }

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function KnowledgeManager({ user, files, onUploaded, title = "RAG 知识库管理", description = "上传奥瑞天境房源文件，索引后进入 RAG 知识库" }: KnowledgeManagerProps) {
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const stats = useMemo(() => ({
    total: files.length,
    indexed: files.filter((file) => file.status === "indexed").length,
    failed: files.filter((file) => file.status === "failed").length,
  }), [files]);

  async function uploadFile(file: File | undefined): Promise<void> {
    if (!file || !user) return;
    setUploading(true);
    setMessage("");
    try {
      const result = await api.uploadKnowledgeFile(user.id, file);
      setMessage(`已处理 ${result.original_filename}，切分 ${result.chunk_count} 个片段，文件已进入 RAG 知识库。`);
      onUploaded();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(event: React.DragEvent<HTMLLabelElement>): void {
    event.preventDefault();
    void uploadFile(event.dataTransfer.files[0]);
  }

  return (
    <section className="module-stack">
      <div className="module-heading"><div><p>{title}</p><h2>{description}</h2></div></div>
      <div className="knowledge-layout">
        <label className="upload-zone" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
          <input accept=".csv,.tsv,.txt,.xlsx,.xls,.pdf,.doc,.docx,.md" disabled={!user || uploading} onChange={(event) => void uploadFile(event.target.files?.[0])} type="file" />
          <strong>{uploading ? "文件入库中..." : "选择或拖拽知识库文件"}</strong>
          <span>用于上传楼盘介绍、价格政策、销售口径、合同说明等资料，文件会直接进入 RAG 知识库索引流程。</span>
        </label>
        <div className="knowledge-stats">
          <article><span>资料总数</span><strong>{stats.total}</strong></article>
          <article><span>已索引</span><strong>{stats.indexed}</strong></article>
          <article><span>失败</span><strong>{stats.failed}</strong></article>
        </div>
      </div>
      {message && <p className="upload-message">{message}</p>}
      <div className="table-card">
        <table>
          <thead><tr><th>文件</th><th>类型</th><th>大小</th><th>状态</th><th>切片</th><th>更新时间</th></tr></thead>
          <tbody>
            {files.map((file) => (
              <tr key={file.id}>
                <td><strong>{file.original_filename}</strong>{file.error_message && <small>{file.error_message}</small>}</td>
                <td>{file.content_type || "unknown"}</td>
                <td>{formatBytes(file.file_size)}</td>
                <td><span className={`status ${file.status}`}>{file.status}</span></td>
                <td>{file.chunk_count}</td>
                <td>{file.updated_at}</td>
              </tr>
            ))}
            {files.length === 0 && <tr><td colSpan={6} className="empty-cell">暂无知识库文件</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
