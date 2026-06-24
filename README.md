# RealEstateRAGSales

RealEstateRAGSales 已从单一 RAG Demo 升级为“房地产销售管理系统 + AI 智能销售模块”。系统采用前后端分离架构：React/Vite 前端、FastAPI 后端、SQLite 数据库，并复用原有 `real_estate_rag` 作为 AI 销售能力。

## 场景和角色

系统服务于楼盘线上咨询和销售跟进场景：

- 管理员：管理用户、楼盘、房源、客户线索、知识库文件和系统看板。
- 销售：查看线索、跟进客户、用 AI 销售回答客户问题、推荐房源。
- 客户：浏览楼盘和房源，向 AI 销售咨询预算、户型、配套、优惠等问题。

原始痛点是楼盘资料分散、价格/优惠/交付等信息容易记错、普通大模型会编造答案。系统通过知识库文件表、RAG 检索、证据阈值和来源校验，让 AI 只基于已入库资料回答；资料不足时明确拒答。

## 系统模块

```text
backend/                  # FastAPI 后端
  app/main.py             # API 入口
  app/database.py         # SQLite schema 和 seed 数据
  app/rag_adapter.py      # 连接业务系统和 RAG 模块
frontend/                 # React/Vite 前端
  src/App.tsx             # 三角色工作台
  src/components/         # 页面组件
src/real_estate_rag/      # 原有 AI 房地产销售 RAG 模块
prompts/                  # Prompt 版本管理
uploads/knowledge/        # 知识库源文件，本地忽略
data/                     # SQLite 数据库，本地忽略
```

## 知识库更新设计

知识库文件不是散落在目录里，而是进入 `knowledge_files` 数据表：

- 上传文件保存到 `uploads/knowledge/`
- `knowledge_files` 记录文件名、类型、大小、上传人、状态、切片数量、向量库路径、错误信息
- 后端解析文件，切分文本，调用 RAG 模块写入 `.vector_store`
- 前端能看到 uploaded / processing / indexed / failed 状态

这样后续可以做定时重建、版本管理、删除重建、按楼盘隔离知识库。

## 运行方式

### 后端

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m backend.app.run
```

后端地址：`http://127.0.0.1:8000`

### 前端

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\frontend
npm install
npm run dev
```

前端地址：`http://127.0.0.1:5173`

## Demo 账号

- 管理员：`admin`
- 销售：`sales_chen`
- 客户：`customer_li`

前端顶部可直接切换三种身份。

## 配置项

配置来自环境变量或项目根目录 `.env`：

- `DEEPSEEK_API_KEY`：DeepSeek API Key。
- `DEEPSEEK_MODEL`：默认 `deepseek-v4-flash`。
- `EMBEDDING_BACKEND`：默认 `hash`，不下载模型；可选 `sentence-transformers`。
- `TOP_K`：检索片段数量。
- `MIN_RETRIEVAL_SCORE`：证据最低分，低于该值直接拒答。
- `PROMPT_VERSION`：Prompt 文件版本，默认 `sales_v1`。
- `LOG_FILE`：默认 `work/app.log`。

## 验证

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m compileall backend src tests
```

前端安装依赖后：

```powershell
cd frontend
npm run build
```

## GitHub 展示亮点

- 完整三角色房地产业务系统，而不是单页聊天 Demo。
- AI 销售作为业务系统模块接入，支持知识库文件表驱动更新。
- 前后端分离，便于部署和扩展。
- SQLite 降低本地运行门槛，后续可迁移 PostgreSQL。
- RAG 具备拒答、来源、Prompt 版本、日志、测试集等工程化要素。
