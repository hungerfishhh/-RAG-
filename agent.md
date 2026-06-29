# Project Agent Notes

This file records project-specific rules for agents working on
`Project-002-RealEstateRAGSales`.

## Scope

- This project is the Aurelia Skyline real estate RAG sales system.
- Keep all project files inside `D:\CodeXWorkSpace\Project-002-RealEstateRAGSales`.
- Do not copy global workspace instructions into this project; keep only project-specific notes here.

## Runtime

- Backend entrypoint: `backend\app\run.py`.
- Frontend entrypoint: `frontend\src\App.tsx`.
- RAG core package: `src\real_estate_rag`.
- Use the project virtual environment at `.venv\Scripts\python.exe` when running Python commands.

## Validation

Before publishing important changes, run:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
cd frontend
npm run build
```

## Data And Secrets

- Do not commit `.env`, local databases, vector-store files, uploaded knowledge files, caches, logs, or build output.
- Keep real API keys out of Git. Use `.env.example` for placeholder configuration only.
- Uploaded knowledge files may contain business-sensitive data; commit only explicit sample data under `assets\sample_data`.

## Frontend Text

- User-visible Chinese text in React/TSX files should be real UTF-8 Chinese text.
- Do not place `\uXXXX` escapes directly in JSX text nodes, because browsers render them literally there.
- After editing Chinese UI text, run the frontend build and visually check key screens when practical.

## GitHub Publishing

- Exclude local Open Design metadata and skills from GitHub.
- Commit project source, docs, tests, scripts, and intentional assets only.
- Push from the current project repository after `origin` points to the intended GitHub repository.
