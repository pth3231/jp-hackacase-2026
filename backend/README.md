# kaeribin API

From backend/ use Python 3.12+ and `uv sync --locked`. Run
`uv run uvicorn app.main:app --reload`. GET /health requires no database.
Run `uv run pytest -m "not docker"` for fast tests or `uv run pytest --cov`
with Docker for the disposable PostgreSQL and S3 tests.

Settings read the repository root .env. Process variables take precedence.
Use the root .env.example and supply DATABASE_URL privately with the
postgresql+psycopg driver. Encode special characters in credentials.
Compose publishes port 5432, so check for an existing local server first.

Alembic shares the application engine unless a test supplies an explicit
sqlalchemy.url. Verify the target before applying revisions. The empty
0001 baseline establishes revision history. Register future ORM models
in app/models/__init__.py for autogeneration. See the root README for
the shared OpenAPI workflow and development scripts.
