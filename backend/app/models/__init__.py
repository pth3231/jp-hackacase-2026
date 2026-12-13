"""Register every ORM model here so Alembic autogeneration sees it."""

from app.models import dispatch as dispatch
from app.models.auth import AuthEvent, User

__all__ = ["AuthEvent", "User"]
