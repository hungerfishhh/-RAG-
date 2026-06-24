# 房地产系统架构

## 架构

```mermaid
flowchart LR
  F[React/Vite 前端] --> A[FastAPI 后端]
  A --> D[(SQLite)]
  A --> U[uploads/knowledge]
  A --> R[RAG 模块]
  R --> V[(.vector_store)]
  R --> L[DeepSeek API]
```

## 三种身份

- 管理员：系统配置、知识库、用户、楼盘和房源。
- 销售：线索、跟进、AI 辅助问答、推荐房源。
- 客户：浏览楼盘、查看房源、咨询 AI 销售。

## 核心数据表

- `users`：三种角色。
- `properties`：楼盘。
- `units`：房源。
- `leads`：客户线索。
- `followups`：销售跟进。
- `conversations` / `messages`：AI 问答会话。
- `knowledge_files`：知识库文件管理和 RAG 入库状态。

## 知识库更新流程

1. 管理员或销售上传文件。
2. 后端写入 `knowledge_files`，状态为 `uploaded`。
3. 后端保存文件到 `uploads/knowledge/`。
4. 后端更新状态为 `processing`。
5. RAG 模块解析、切块、向量化并写入 `.vector_store`。
6. 成功后状态为 `indexed`，失败后状态为 `failed` 并记录错误。
