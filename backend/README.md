# Logistics Booking API

A FastAPI modular monolith. Run these commands from `backend/` using Python 3.13.

## First setup

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

## Run locally

In each new shell, activate the environment and start the server.

```sh
source .venv/bin/activate
uvicorn app.main:app --reload
```

Check [health](http://127.0.0.1:8000/health) or open [Swagger UI](http://127.0.0.1:8000/docs).
Run `python -m pytest -q` in an activated shell. The health check and test work without PostgreSQL.

## Database

Before using PostgreSQL, create the database and set `DATABASE_URL` in the environment
or copy `.env.example` to `.env` and replace the placeholders. Use the
`postgresql+psycopg` driver and URL-encode special characters in credentials.
Environment variables override the file.

Import future models in `app/models/__init__.py` so Alembic can discover them.
Generate a revision with `alembic revision --autogenerate -m "Describe change"`,
review it, then run `alembic upgrade head`. No revisions exist yet.
