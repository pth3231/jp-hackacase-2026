"""E2E only: one known driver, the demo network, and that driver on every trip.

automation/start-backend.sh runs this against a database it has just recreated.
"""

from datetime import UTC, datetime

from app.auth import service
from app.core.config import settings
from app.db.session import SessionLocal
from app.domain.roles import Role
from scripts.seed_dispatch import assign_driver, seed

DRIVER_EMAIL = "driver@e2e.example"
DRIVER_PASSWORD = "correct horse battery"  # noqa: S105 - test-only account on a throwaway database


def main() -> None:
    with SessionLocal() as session:
        service.create_user(
            session,
            service.context_for(settings),
            email=DRIVER_EMAIL,
            password=DRIVER_PASSWORD,
            display_name="E2E Driver",
            role=Role.delivery,
            carrier="Hakusan Delivery",
        )
        seed(session, datetime.now(UTC))
        assign_driver(session)
        session.commit()


if __name__ == "__main__":
    main()
