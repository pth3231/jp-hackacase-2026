from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    username: Mapped[str] = mapped_column(String(50))
    email: Mapped[str] = mapped_column(String(254))
    password_hash: Mapped[str | None] = mapped_column()
    role: Mapped[str] = mapped_column(String(32))
    admin_role: Mapped[str | None] = mapped_column(String(32))
    display_name: Mapped[str] = mapped_column(String(100))
    phone_number: Mapped[str | None] = mapped_column(String(16))
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    approval_status: Mapped[str | None] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.statement_timestamp()
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    failed_login_attempts: Mapped[int] = mapped_column(server_default=text("0"))
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    auth_version: Mapped[int] = mapped_column(server_default=text("1"))

    __table_args__ = (
        CheckConstraint(
            "btrim(username) <> '' AND btrim(username) !~ '^\\s|\\s$'",
            name="ck_users_username_nonblank",
        ),
        CheckConstraint(
            "btrim(email) <> '' AND btrim(email) !~ '^\\s|\\s$'", name="ck_users_email_nonblank"
        ),
        CheckConstraint("display_name ~ '\\S'", name="ck_users_display_name_nonblank"),
        Index("uq_users_username_normalized", func.lower(func.btrim(username)), unique=True),
        Index("uq_users_email_normalized", func.lower(func.btrim(email)), unique=True),
        Index("ix_users_role_is_active", "role", "is_active"),
        Index("ix_users_created_at", "created_at"),
        CheckConstraint("role IN ('shipper','delivery_agent','admin')", name="ck_users_role"),
        CheckConstraint(
            "admin_role IN ('ops_viewer','ops_manager','super_admin')", name="ck_users_admin_role"
        ),
        CheckConstraint(
            "(role = 'admin') = (admin_role IS NOT NULL)", name="ck_users_admin_consistency"
        ),
        CheckConstraint(
            "approval_status IN ('pending','approved','rejected')", name="ck_users_approval_status"
        ),
        CheckConstraint(
            "(role = 'delivery_agent') = (approval_status IS NOT NULL)",
            name="ck_users_approval_consistency",
        ),
        CheckConstraint("failed_login_attempts >= 0", name="ck_users_failed_login_attempts"),
        CheckConstraint("auth_version >= 1", name="ck_users_auth_version"),
    )
