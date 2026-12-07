# Keep Track Assessment Service

Internal Python (FastAPI) service that runs website assessments. It is not exposed to the internet and never connects to the application database (decisions 0002 and 0003).

- Design: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) section 5
- Security rules: [docs/SECURITY.md](../../docs/SECURITY.md) section 3
- Setup: [docs/SETUP.md](../../docs/SETUP.md)

```bash
uv sync                                     # install
uv run uvicorn app.main:get_app --factory --reload --port 8000
uv run arq app.worker.WorkerSettings        # worker
uv run pytest && uv run ruff check . && uv run mypy
uv run python -m app.export_openapi         # after any API change
```
