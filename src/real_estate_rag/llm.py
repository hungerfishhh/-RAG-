from __future__ import annotations

from .config import AppConfig


class DeepSeekClient:
    def __init__(self, config: AppConfig) -> None:
        self.config = config

    def chat(self, system_prompt: str, user_prompt: str) -> str:
        if not self.config.deepseek_api_key:
            raise RuntimeError("缺少 DEEPSEEK_API_KEY。请复制 .env.example 为 .env 并填入 DeepSeek API Key。")

        try:
            from openai import OpenAI
        except ImportError as exc:
            raise RuntimeError("调用 DeepSeek 需要安装 openai Python SDK。") from exc

        client = OpenAI(api_key=self.config.deepseek_api_key, base_url=self.config.deepseek_base_url)
        response = client.chat.completions.create(
            model=self.config.deepseek_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.2,
        )
        return response.choices[0].message.content or ""
