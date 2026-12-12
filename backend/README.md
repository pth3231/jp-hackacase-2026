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

## Account persistence

Username and email comparisons use PostgreSQL lower(btrim(value)) in both unique
indexes and lookups. Case and surrounding ordinary spaces do not distinguish
accounts. After ordinary spaces are stripped, empty values and remaining
PostgreSQL whitespace at either boundary are rejected. Stored spelling is
preserved. No Unicode normalization is applied. Display names must contain a
non-whitespace character.

Identity issuers must come from a canonical, verified provider namespace.
Issuer and subject are nonblank, exact, case-sensitive keys. On existing
identities, ORM flushes reject changes to user_id, issuer or subject before
issuing an UPDATE. Bulk DML and direct SQL bypass this ORM safeguard.
Do not use them to change identity ownership or keys.

UserRepository creation methods accept only transient ORM instances. The caller
owns the session and transaction. Repository methods flush writes but never
commit, close the session or unconditionally roll back the caller's work.
A rejected operation can leave a dirty or failed session. Catching ValueError
does not cancel unrelated pending changes. Roll back the affected transaction
or savepoint before reusing the session.

SQLAlchemy manages updated_at on update. Direct SQL writers must set it themselves.
