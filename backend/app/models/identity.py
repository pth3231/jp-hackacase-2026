from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Text,
    UniqueConstraint,
    event,
    func,
    inspect,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

if TYPE_CHECKING:
    from sqlalchemy import Connection
    from sqlalchemy.orm import Mapper


class UserIdentity(Base):
    """Issuer is the canonical verified provider namespace. Both keys are opaque."""

    __tablename__ = "user_identities"
    __table_args__ = (
        CheckConstraint("issuer ~ '\\S'", name="ck_user_identities_issuer_nonblank"),
        CheckConstraint("subject ~ '\\S'", name="ck_user_identities_subject_nonblank"),
        UniqueConstraint("issuer", "subject", name="uq_user_identities_issuer_subject"),
        Index("ix_user_identities_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", name="fk_user_identities_user_id"))
    issuer: Mapped[str] = mapped_column(Text)
    subject: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


@event.listens_for(UserIdentity, "before_update")
def _protect_identity(
    mapper: "Mapper[UserIdentity]", connection: "Connection", target: UserIdentity
) -> None:
    """Reject key changes during explicit flushes and query-triggered autoflush."""
    attrs = inspect(target).attrs
    if any(attrs[key].history.has_changes() for key in ("user_id", "issuer", "subject")):
        raise ValueError("External identity owner, issuer and subject are immutable")
