import { useState } from "react";
import { api } from "../lib/api";
import type { KnowledgeFile, User } from "../lib/types";

interface KnowledgeManagerProps { user: User | null; files: KnowledgeFile[]; onUploaded: () => void; }

export function KnowledgeManager({ user, files, onUploaded }: KnowledgeManagerProps) {
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setMessage("");
    try {
      const result = await api.uploadKnowledgeFile(user.id, file);
      setMessage(`已处理 ${result.original_filename}，切分 ${result.chunk_count} 个片段`);
      onUploaded();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <section className="panel knowledge-panel">
      <div className="section-title"><span>知识库管理</span><strong>文件表驱动 RAG 更新</strong></div>
      <label className="upload-box"><input disabled={!user || uploading} onChange={handleUpload} type="file" /><span>{uploading ? "解析入库中..." : "上传楼盘资料 / 房源表"}</span></label>
      {message && <p className="upload-message">{message}</p>}
      <div className="knowledge-table">
        {files.map((file) => <article key={file.id}><div><strong>{file.original_filename}</strong><small>{file.content_type || "unknown"}</small></div><span className={`status ${file.status}`}>{file.status}</span><em>{file.chunk_count} chunks</em></article>)}
      </div>
    </section>
  );
}

