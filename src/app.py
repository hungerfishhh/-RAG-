from __future__ import annotations

from pathlib import Path
import sys
import tempfile

import streamlit as st

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from real_estate_rag.config import AppConfig
from real_estate_rag.documents import load_documents_from_path
from real_estate_rag.intent import INTENT_LABELS
from real_estate_rag.logging_config import configure_logging
from real_estate_rag.rag import RealEstateRAG


st.set_page_config(page_title="AI 房地产智能销售", layout="wide")


@st.cache_resource(show_spinner=False)
def get_rag() -> RealEstateRAG:
    config = AppConfig.from_env()
    configure_logging(config)
    return RealEstateRAG.from_config(config)


def save_uploaded_file(uploaded_file) -> Path:
    temp_dir = Path(tempfile.mkdtemp(prefix="real-estate-rag-"))
    path = temp_dir / uploaded_file.name
    path.write_bytes(uploaded_file.getbuffer())
    return path


def main() -> None:
    st.title("AI 房地产智能销售")
    st.caption("面向置业顾问和线上楼盘咨询的 RAG 销售助手：只基于已上传资料回答，资料不足时明确拒答。")

    rag = get_rag()
    config = AppConfig.from_env()

    if not config.deepseek_api_key:
        st.warning("未检测到 DEEPSEEK_API_KEY。可以先构建知识库；聊天回答需要在 .env 或环境变量中配置 API Key。")
    if rag.embedder.using_hash_backend:
        st.info("当前使用离线哈希检索。生产环境请配置 DASHSCOPE_API_KEY，并使用 EMBEDDING_BACKEND=dashscope / text-embedding-v4。")
    else:
        st.success(f"当前使用语义嵌入模型：{rag.embedder.active_backend} / {config.embedding_model}")

    with st.sidebar:
        st.header("知识库")
        uploaded_files = st.file_uploader(
            "上传资料",
            type=["pdf", "docx", "md", "txt", "csv", "xlsx", "xls"],
            accept_multiple_files=True,
        )
        rebuild = st.button("构建 / 刷新知识库", type="primary")
        st.divider()
        st.metric("当前片段数", rag.store.count())
        st.caption(f"回答模型: {config.deepseek_model} | 嵌入: {rag.embedder.active_backend} / {config.embedding_model}")
        st.caption(f"Prompt: {config.prompt_version} | TopK: {config.top_k} | 证据阈值: {config.min_retrieval_score}")
        if st.button("清空知识库"):
            rag.reset()
            st.success("知识库已清空。")
            st.rerun()

    if rebuild:
        if not uploaded_files:
            st.error("请先上传至少一个资料文件。")
        else:
            all_chunks = []
            failures = []
            for uploaded_file in uploaded_files:
                try:
                    path = save_uploaded_file(uploaded_file)
                    all_chunks.extend(load_documents_from_path(path))
                except Exception as exc:
                    failures.append(f"{uploaded_file.name}: {exc}")
            rag.ingest(all_chunks)
            st.success(f"已写入 {len(all_chunks)} 个知识片段。")
            if failures:
                st.warning("部分文件解析失败：\n" + "\n".join(failures))
            st.rerun()

    examples = [
        "这个楼盘适合刚需客户吗？",
        "总价 300 万以内有什么推荐？",
        "项目附近有哪些交通和商业配套？",
        "现在有什么优惠政策？",
    ]

    if "messages" not in st.session_state:
        st.session_state.messages = []

    st.subheader("示例问题")
    cols = st.columns(len(examples))
    for col, question in zip(cols, examples):
        if col.button(question):
            st.session_state.pending_question = question

    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            st.markdown(message["content"])

    prompt = st.chat_input("请输入客户问题")
    if not prompt and st.session_state.get("pending_question"):
        prompt = st.session_state.pop("pending_question")

    if prompt:
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)

        with st.chat_message("assistant"):
            try:
                result = rag.answer(prompt)
                st.markdown(result.answer)
                with st.expander("推理过程", expanded=False):
                    st.write(f"识别意图：{INTENT_LABELS.get(result.intent.name, result.intent.name)}")
                    st.write(f"意图置信度：{result.intent.confidence:.2f}")
                    st.write(f"槽位：{result.intent.slots or '无'}")
                    st.write(f"Prompt 版本：{result.prompt_version}")
                    st.write(f"校验状态：{result.validation_status}")
                    st.write(f"检索分数：{[round(score, 3) for score in result.retrieval_scores]}")
                if result.sources:
                    with st.expander("查看来源", expanded=True):
                        for idx, source in enumerate(result.sources, start=1):
                            st.markdown(f"**来源 {idx}: {source.source}**")
                            st.caption(source.summary)
                            st.write(source.content)
                st.session_state.messages.append({"role": "assistant", "content": result.answer})
            except Exception as exc:
                st.error(str(exc))


if __name__ == "__main__":
    main()
