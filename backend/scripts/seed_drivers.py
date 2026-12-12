"""Seed 25 sample drivers per carrier (role `delivery`), tied to their carrier.

Usage: SEED_DRIVER_PASSWORD='...' uv run python -m scripts.seed_drivers   (idempotent)
Emails are <given>.<family>@<carrier>.example: the reserved .example domain, never a real mailbox.
"""

import os

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import service
from app.core.config import settings
from app.db.session import SessionLocal
from app.domain.roles import Role
from app.models import User
from scripts.driver_names import CARRIERS


def seed_drivers(session: Session, ctx: service.Context, password: str) -> int:
    """Create the missing drivers; returns how many were added."""
    existing = set(session.execute(select(User.email)).scalars())
    added = 0
    for carrier, (slug, drivers) in CARRIERS.items():
        for d in drivers:
            email = f"{d.given_romaji}.{d.family_romaji}@{slug}.example".lower()
            if email in existing:
                continue
            service.create_user(
                session,
                ctx,
                email=email,
                password=password,
                display_name=f"{d.family} {d.given}",
                role=Role.delivery,
                carrier=carrier,
                event="user_provisioned",
            )
            added += 1
    return added


def main() -> None:
    password = os.environ.get("SEED_DRIVER_PASSWORD", "")
    if not password:
        raise SystemExit(
            "Set SEED_DRIVER_PASSWORD (the shared sign-in password for sample drivers)"
        )
    with SessionLocal() as session:
        added = seed_drivers(session, service.context_for(settings), password)
        session.commit()
    print(f"{added} drivers added")


if __name__ == "__main__":
    main()
