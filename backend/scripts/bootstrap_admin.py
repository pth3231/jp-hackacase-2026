"""Create the first super_admin from BOOTSTRAP_ADMIN_* env vars (no-op if one exists).

Usage: cd backend && uv run python -m scripts.bootstrap_admin
"""

from app.auth import service
from app.core.config import settings
from app.db.session import SessionLocal


def main() -> None:
    email = settings.bootstrap_admin_email
    password = settings.bootstrap_admin_password.get_secret_value()
    if not email or not password:
        raise SystemExit("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD")
    with SessionLocal() as session:
        created = service.ensure_super_admin(
            session, service.context_for(settings), email, password
        )
        session.commit()
    print("super_admin created" if created else "a super_admin already exists; nothing to do")


if __name__ == "__main__":
    main()
