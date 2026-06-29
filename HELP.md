# HELP - 奥瑞天境 RAG 销售管理系统开发说明

本文档用于帮助开发人员理解 `Project-002-RealEstateRAGSales` 的目录职责、关键文件、运行入口、数据存储和维护规则。

## 系统分层

项目主要分为三层：

- `frontend/`：React + Vite 前端，负责登录、角色路由、管理端、销售工作台和客户门户。
- `backend/`：FastAPI 后端，负责登录鉴权、用户、项目、房源、线索、跟进、客户意向、知识库上传和 AI 聊天接口。
- `src/real_estate_rag/`：RAG 核心，负责文档解析、文本切片、embedding、向量存储、检索、提示词拼装、LLM 调用和安全边界。

## 前端目录与关键文件

```text
frontend/src/App.tsx                         # 登录、角色路由、管理端主壳
frontend/src/components/SalesWorkbench.tsx   # 销售工作台
frontend/src/components/CustomerPortal.tsx   # 客户门户
frontend/src/components/AiChat.tsx           # 销售端和客户端复用的 AI 聊天组件
frontend/src/components/KnowledgeManager.tsx # 知识库上传和状态展示组件
frontend/src/components/PropertyBoard.tsx    # 房源/项目资料展示相关组件
frontend/src/lib/api.ts                      # 前端 API 请求封装
frontend/src/lib/types.ts                    # 前端共享类型
frontend/src/styles/main.css                 # 全局样式和角色页面样式
```

### 客户门户注意事项

`CustomerPortal.tsx` 是客户角色页面，包含：

- 楼盘总览：状态、均价、地址、可售套数、标签等。
- 房源浏览：户型、预算、状态筛选和分页。
- 房源详情弹窗：价格、面积、状态、亮点信息。
- AI 咨询：通过 `AiChat` 调用 `/api/ai/chat`。
- 购房意向：通过 `/api/customer/inquiries` 提交。

客户门户不能暴露管理员或销售能力，例如用户管理、知识库上传、跟进管理、房源编辑等。

前端可见中文必须用真实 UTF-8 中文写入。不要在 JSX 文本节点里直接写 `\uXXXX`，否则浏览器会原样显示转义字符。

## 后端目录与关键文件

```text
backend/app/main.py        # FastAPI 路由定义
backend/app/services.py    # 业务服务层
backend/app/schemas.py     # Pydantic 请求/响应模型
backend/app/security.py    # X-User-Id 鉴权和角色校验
backend/app/database.py    # SQLite 建表、迁移和种子数据
backend/app/rag_adapter.py # 业务 API 到 RAG 核心模块的适配层
backend/app/run.py         # 后端本地启动入口
```

### 客户意向接口

`POST /api/customer/inquiries` 接收 `CustomerInquiryRequest`，返回 `Lead`。

后端创建客户意向时会强制：

- `assigned_sales_id = None`
- `status = "new"`

这样可以避免客户端伪造销售分配或直接提交已关闭状态。

## RAG 核心目录与关键文件

```text
src/real_estate_rag/documents.py    # Word/PDF/文本等文档读取与解析
src/real_estate_rag/chunking.py     # 文本切片
src/real_estate_rag/embeddings.py   # embedding 后端封装，包含 DashScope 与 hash 后端
src/real_estate_rag/vector_store.py # 本地向量库读写与相似度检索
src/real_estate_rag/rag.py          # RAG 编排流程
src/real_estate_rag/llm.py          # 大模型调用封装
src/real_estate_rag/guardrails.py   # 问答安全边界和输出限制
src/real_estate_rag/prompts.py      # 提示词加载与组装
src/real_estate_rag/config.py       # 配置读取
```

用户上传 Word 或 PDF 后，系统会先解析文档文本，再按规则切片，把切片送入 embedding 模型生成向量，最后写入本地向量库。用户提问时，系统先用问题向量检索相关切片，再把检索结果和问题一起交给大模型生成回答。

## 数据与文件存储

```text
data/real_estate_system.db          # SQLite 数据库
uploads/knowledge/                  # 知识库上传原文件
.vector_store/chunks.json           # 文档切片与元数据
.vector_store/vectors.npy           # 向量矩阵
assets/aurelia-skyline-icon.png     # 项目图标源文件
frontend/public/aurelia-skyline-icon.png # 前端公开图标
agent.md                           # 本项目专属 Agent 协作约束与验证规则
```

知识库上传会实时写入本地文件和数据库，并更新向量库。历史测试上传记录已经清理，当前需要重新上传非敏感资料。

## 运行命令

后端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
.\.venv\Scripts\python.exe backend\app\run.py
```

前端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\frontend
npm run dev
```

访问地址：

- 前端：`http://127.0.0.1:5173`
- 后端：`http://127.0.0.1:8000`
- 后端 API 文档：`http://127.0.0.1:8000/docs`

## IntelliJ 配置建议

如果 IntelliJ 提示“未为模块配置 Python 解释器”，需要在项目 SDK 或 Python Interpreter 中选择：

```text
D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\.venv\Scripts\python.exe
```

后端运行配置建议：

```text
名称：Backend API
类型：Python
脚本路径：D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\backend\app\run.py
工作目录：D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
环境变量：PYTHONUNBUFFERED=1
```

后端服务启动后会持续运行，所以控制台不会自动退出；需要停止时点击红色停止按钮。

## 验证命令

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m compileall backend src tests
cd frontend
npm run build
```

## 不应提交的本地生成内容

- `.venv/`
- `.pytest_cache/`
- `.vector_store/`
- `.idea/`
- `data/*.db`
- `data/*.sqlite`
- `uploads/knowledge/*`，但保留 `uploads/knowledge/.gitkeep`
- `outputs/*`，但保留 `outputs/.gitkeep`
- `work/*`，但保留 `work/.gitkeep`
- `frontend/node_modules/`
- `frontend/dist/`
- `frontend/tsconfig.tsbuildinfo`
- `.od-skills/`
- `*.artifact.json`
- `.env`

## 维护规则

- 用户可见的项目状态、运行方式、演示账号、数据存储说明变更时，更新 `README.md`。
- 目录结构、关键文件、接口契约、运行入口、开发注意事项变更时，更新 `HELP.md`。
- Agent 协作规则、验证命令、提交边界变更时，更新 `agent.md`。
- 不要把全局控制台、SOP、踩坑文档复制进项目目录。
- 下载工具、依赖、模型、仓库或脚本前，必须先说明下载内容、用途和存放路径，并等待用户确认。
- 密钥只放在本地 `.env` 或系统环境变量中，不要提交到仓库。
## 终端脚本

```text
scripts/run-backend.ps1       # 在项目根目录启动 FastAPI 后端，监听 127.0.0.1:8000
scripts/run-frontend.ps1      # 在 frontend 目录启动 Vite 前端，监听 127.0.0.1:5173
scripts/stop-dev-services.ps1 # 关闭监听 8000 和 5173 的开发服务
```

开发时推荐打开两个终端：一个运行后端脚本，一个运行前端脚本。这样比 IntelliJ 绿色按钮更直观，日志会直接显示在终端里，停止服务也可以直接按 `Ctrl+C`。
