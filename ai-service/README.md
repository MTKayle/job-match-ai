# JobMatch AI backend

Backend-only modular monolith for JobMatch AI. It exposes FastAPI endpoints and owns PostgreSQL data; no frontend, message broker, cache, or separate vector database is included.

## Local setup

1. Install Python 3.12+ and Docker Desktop.
2. Copy `.env.example` to `.env`, then replace `JWT_SECRET_KEY` with a random value of at least 32 characters.
3. Start the complete stack:

   ```powershell
   cd backend
   docker compose up --build
   ```

The API is at `http://localhost:8000`; Swagger UI is at `http://localhost:8000/docs`; health is at `GET /health`.

For a local virtual environment instead of Docker:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

Use a host-addressable database URL in `.env` for this mode, for example `postgresql+asyncpg://jobmatch:jobmatch@localhost:5432/jobmatch`.

## Verification commands

```powershell
pytest
ruff check app tests
black --check app tests
mypy app
```

## Current API

- `GET /health`
- `POST /api/v1/auth/register` (CANDIDATE or RECRUITER self-registration)
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh` (rotates refresh token)
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

Database changes are applied only through Alembic. The `vector` PostgreSQL extension is enabled now, but embeddings are deliberately deferred until an embedding model and vector dimension are selected.
