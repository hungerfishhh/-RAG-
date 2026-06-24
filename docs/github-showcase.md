# GitHub 展示说明

## 推荐展示内容

- README 中放项目目标、架构图、运行方式和简历亮点。
- 上传脱敏示例资料到 `assets/sample_data/`。
- 截图可放在 `assets/`，README 中引用。
- 不上传 `.env`、真实客户资料、向量库缓存和模型文件。

## 推荐提交前检查

```powershell
python -m pytest
python -m compileall src tests
```

## 后续可部署方向

GitHub Pages 不能安全运行带 API Key 的 Python RAG 后端。若需要公网 Demo，建议后续部署到支持 Python 后端的平台，例如 Render、Railway、Hugging Face Spaces 或自有服务器。
