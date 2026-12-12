from uuid import UUID

from sqlalchemy import func, inspect, select
from sqlalchemy.orm import Session

from app.models import User, UserIdentity


class UserRepository:
    """Flush writes for generated values. The caller owns the transaction."""

    def __init__(self, session: Session) -> None:
        self.session = session

    def create(self, user: User) -> User:
        if not inspect(user).transient:
            raise ValueError("Expected a new user")
        self.session.add(user)
        self.session.flush()
        return user

    def get_by_id(self, user_id: UUID) -> User | None:
        return self.session.get(User, user_id)

    def get_by_username(self, username: str) -> User | None:
        return self.session.scalar(
            select(User).where(
                func.lower(func.btrim(User.username)) == func.lower(func.btrim(username))
            )
        )

    def get_by_email(self, email: str) -> User | None:
        return self.session.scalar(
            select(User).where(func.lower(func.btrim(User.email)) == func.lower(func.btrim(email)))
        )

    def create_identity(self, identity: UserIdentity) -> UserIdentity:
        state = inspect(identity)
        if not state.transient:
            if state.persistent and state.session is self.session:
                # A rejected transfer must not leak through a later autoflush.
                self.session.expire(identity, ["user_id", "issuer", "subject"])
            raise ValueError("Expected a new identity")
        self.session.add(identity)
        self.session.flush()
        return identity

    def get_identity(self, issuer: str, subject: str) -> UserIdentity | None:
        return self.session.scalar(
            select(UserIdentity).where(
                UserIdentity.issuer == issuer, UserIdentity.subject == subject
            )
        )
