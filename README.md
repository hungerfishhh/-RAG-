# 奥瑞天境 RAG 销售管理系统

本项目是一个面向单楼盘销售场景的本地 RAG 销售管理系统。前端使用 React/Vite，后端使用 FastAPI，本地数据使用 SQLite，RAG 核心逻辑放在 `src/real_estate_rag`，用于文档解析、切片、向量化检索和 AI 回答生成。

## 项目目标

系统围绕“奥瑞天境”这个楼盘搭建销售工作流：管理员维护用户、房源资料和 RAG 知识库；销售人员管理客户线索、跟进记录、房源匹配和 AI 辅助问答；客户可以浏览房源、向 AI 顾问提问，并提交购房意向。

## 当前状态

已实现：

- 登录与角色路由：`admin`、`sales`、`customer` 登录后进入不同工作区。
- 管理端：数据看板、RAG 知识库上传、用户管理、房源资料上传解析、手工录入入口。
- 销售端：线索管理、跟进记录、房源匹配、AI 助手、只读房源查看。
- 客户端：楼盘总览、房源筛选与分页、房源详情弹窗、AI 咨询、购房意向提交。
- 后端 API：登录、用户、项目、房源、线索、跟进、客户意向、知识库上传、AI 聊天。
- RAG 向量化：已接入阿里云 DashScope embedding，默认模型为 `text-embedding-v4`。

待完善：

- 管理端上传/编辑后的结构化房源持久化 CRUD 还需要继续补齐。
- AI 回答审核、人工反馈和运营复盘闭环还没有完成。
- 生产级登录会话/JWT 尚未接入，目前接口鉴权仍主要依赖 `X-User-Id` 请求头。

## 演示账号

- 管理员：`admin / admin123`
- 销售：`sales_chen / sales123`
- 客户：`customer_li / customer123`

## 目录说明

```text
backend/                  # FastAPI 后端服务
frontend/                 # React/Vite 前端应用
src/real_estate_rag/      # RAG 核心模块：解析、切片、向量、检索、生成
prompts/                  # 提示词版本与模板
assets/                   # 项目素材，包含奥瑞天境图标
assets/sample_data/       # 示例楼盘与房源数据
agent.md                  # 本项目专属 Agent 协作约束与验证规则
data/                     # 本地 SQLite 数据库目录，运行时生成，默认不提交
uploads/knowledge/        # 用户上传的知识库原始文件，默认不提交，仅保留 .gitkeep
.vector_store/            # 本地向量索引与切片缓存，运行时生成，默认不提交
outputs/                  # 输出物目录
work/                     # 临时分析、日志、草稿目录
tests/                    # 后端与 RAG 测试
```

## 运行方式

后端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
.\.venv\Scripts\python.exe backend\app\run.py
```

后端默认地址：

- 接口根地址：`http://127.0.0.1:8000`
- API 文档：`http://127.0.0.1:8000/docs`
- 健康检查：`http://127.0.0.1:8000/api/health`

前端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\frontend
npm run dev
```

前端默认地址：

- `http://127.0.0.1:5173`

## 环境变量

环境变量可参考 `.env.example`。常用配置如下：

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
DASHSCOPE_API_KEY=your_dashscope_api_key_here
EMBEDDING_BACKEND=dashscope
EMBEDDING_MODEL=text-embedding-v4
```

如果离线测试或临时没有 DashScope 密钥，可以把 embedding 后端改回本地 hash 方案：

```env
EMBEDDING_BACKEND=hash
```

注意：启用 DashScope 后，上传到知识库的文档切片会发送给阿里云 embedding 服务做向量化。请只上传确认可以外发处理的非敏感资料。

## 数据存储位置

- SQLite 数据库：`data\real_estate_system.db`
- 知识库上传原文件：`uploads\knowledge\`
- 向量切片缓存：`.vector_store\chunks.json`
- 向量矩阵文件：`.vector_store\vectors.npy`
- 项目图标源文件：`assets\aurelia-skyline-icon.png`
- 前端公开图标：`frontend\public\aurelia-skyline-icon.png`

用户在系统里上传知识库文件后，后端会把原始文件保存到 `uploads\knowledge\`，同时把文件记录写入 SQLite，并更新本地向量库。历史测试上传内容已清理，后续需要重新上传真实可用资料。

## IntelliJ 运行建议

如果要在 IntelliJ 里直接运行后端，运行配置建议使用：

- Python 解释器：`D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\.venv\Scripts\python.exe`
- 脚本路径：`D:\CodeXWorkSpace\Project-002-RealEstateRAGSales\backend\app\run.py`
- 工作目录：`D:\CodeXWorkSpace\Project-002-RealEstateRAGSales`

运行后端服务时进程会一直保持运行，这是正常现象。前端需要另开一个终端执行 `npm run dev`。

## 验证命令

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m compileall backend src tests
cd frontend
npm run build
```

## 重要决策

- 客户端只能浏览房源、咨询 AI、提交意向，不开放管理员或销售操作。
- 客户意向通过 `POST /api/customer/inquiries` 提交，后端会强制 `assigned_sales_id = None`、`status = "new"`。
- 当前前端不新增 UI 依赖，继续复用现有奥瑞天境视觉体系和共享 CSS。
- 项目文档使用中文维护；代码标识符、框架名、命令和 API 路径保留英文。
## 推荐的终端启动脚本

以后不要依赖 IntelliJ 绿色运行按钮启动后端，推荐直接在终端执行项目脚本。

启动后端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
powershell -ExecutionPolicy Bypass -File .\scripts\run-backend.ps1
```

启动前端：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
powershell -ExecutionPolicy Bypass -File .\scripts\run-frontend.ps1
```

关闭前后端开发服务：

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
powershell -ExecutionPolicy Bypass -File .\scripts\stop-dev-services.ps1
```

后端终端保持运行是正常现象；要停止服务时，在对应终端按 `Ctrl+C`，或者运行上面的关闭脚本。
