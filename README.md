# RealEstateRAGSales

## 项目定位

RealEstateRAGSales 是一个面向“房地产线上咨询 / 置业顾问辅助”的 AI 销售 RAG 项目。使用者是置业顾问、渠道销售或楼盘运营人员；使用场景是客户在网页、私域群、企微或门店咨询时，销售需要快速、准确地回答楼盘价格、户型、配套、优惠政策和交付风险等问题。

传统销售问答的痛点：

- 楼盘资料分散在 PDF、Word、Excel、销售话术和临时政策里，人工查找慢。
- 新销售容易记错价格、优惠、交付、学区等高风险信息。
- 普通大模型容易编造一个“很真”的答案，反而增加合规风险。
- 项目想放到 GitHub 简历展示时，需要能讲清楚业务场景、工程流程和安全边界。

本项目解决的问题：把楼盘资料和房源表构造成本地知识库，让 AI 只基于检索到的资料回答；如果资料不足，就明确拒答并提示补充知识库。

## 当前功能

- Streamlit 本地 Web 页面。
- PDF、Word、Markdown、TXT 文档导入。
- CSV、Excel 房源表导入。
- 文档切块、本地向量检索、来源展示。
- 用户意图识别：预算选房、户型推荐、区位配套、优惠政策、风险合同、综合咨询。
- DeepSeek OpenAI-compatible 聊天调用。
- 证据不足拒答、回答来源校验、失败兜底。
- 统一配置管理、日志记录、Prompt 版本管理、测试集沉淀。

## 完整流程

```text
用户上传资料
  -> 文档/表格解析
  -> 切分为知识片段
  -> 向量化并保存到 .vector_store

用户输入问题
  -> 意图识别和槽位提取
  -> 调用检索工具查询知识库
  -> 判断证据分数是否达标
  -> 证据不足：拒答
  -> 证据充足：加载指定版本 Prompt
  -> 拼接检索资料和问题
  -> 调用 DeepSeek 生成答案
  -> 校验是否引用来源
  -> 失败时兜底拒答
  -> 展示答案、来源和推理过程
```

## 目录说明

```text
Project-002-RealEstateRAGSales/
  README.md
  docs/                  # 需求、RAG流程、GitHub展示说明
  prompts/               # Prompt 版本管理
  src/
    app.py               # Streamlit 入口
    real_estate_rag/     # RAG 核心模块
  tests/                 # 行为测试和评估样例
  assets/sample_data/    # 脱敏示例资料
  outputs/               # 演示输出，默认不提交内容
  work/                  # 日志、草稿和实验记录，默认不提交内容
```

## 运行方式

第一次运行前需要在项目目录内安装依赖。安装依赖会写入项目虚拟环境；如果后续把 `EMBEDDING_BACKEND` 改成 `sentence-transformers`，首次加载 embedding 模型可能下载模型缓存，下载前应先确认存放路径和用途。

```powershell
cd D:\CodeXWorkSpace\Project-002-RealEstateRAGSales
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# 可选：确认允许下载 sentence-transformers/模型后，再执行 pip install -r requirements-optional.txt
copy .env.example .env
# 编辑 .env，填入 DEEPSEEK_API_KEY
streamlit run src\app.py
```

浏览器打开：`http://localhost:8501`

## 配置项

配置来自环境变量或项目根目录 `.env`：

- `DEEPSEEK_API_KEY`：DeepSeek API Key。
- `DEEPSEEK_MODEL`：默认 `deepseek-v4-flash`。
- `EMBEDDING_BACKEND`：默认 `hash`，不下载模型；可选 `sentence-transformers`。
- `TOP_K`：检索片段数量。
- `MIN_RETRIEVAL_SCORE`：证据最低分，低于该值直接拒答。
- `PROMPT_VERSION`：Prompt 文件版本，默认 `sales_v1`。
- `LOG_FILE`：默认 `work/app.log`。

## 工程化设计

- 配置管理：`AppConfig` 统一读取模型、检索、日志、Prompt 版本等参数。
- 日志记录：启动后写入 `work/app.log`，记录入库、检索、拒答、生成、校验失败等关键事件。
- 异常处理：上传文件逐个解析，失败文件单独提示；LLM 缺 Key 或 SDK 缺失时给明确错误。
- Prompt 版本管理：`prompts/sales_v1.md` 可独立维护，配置 `PROMPT_VERSION` 切换版本。
- 结果校验：模型回答必须有来源标注；否则兜底拒答，避免无依据答案。
- 测试集沉淀：`tests/fixtures/evaluation_cases.jsonl` 记录典型问题、期望意图和是否应拒答。

## 简历亮点

- 实现完整 RAG Agent 流程，而不是简单聊天壳。
- 支持非结构化楼盘资料和结构化房源表两类真实业务数据。
- 显式设计证据门槛和拒答机制，降低房地产销售场景的幻觉风险。
- 使用 DeepSeek 兼容 OpenAI SDK，便于替换模型服务商。
- 具备配置、日志、Prompt、测试集等工程化要素，适合 GitHub 展示。

## 安全边界

- `.env`、真实知识库、向量库、日志、虚拟环境和模型缓存均不会提交。
- GitHub 仓库只放代码、文档和脱敏示例资料。
- 价格、优惠、交付、政策、学区、合同等内容必须以知识库和官方口径为准。

## 待办事项

- 增加楼盘/房源字段筛选器。
- 增加在线部署版本，例如 Render、Railway 或 Hugging Face Spaces。
- 增加销售线索收集和会话导出。
- 增加管理员端资料版本管理。
