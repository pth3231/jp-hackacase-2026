import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import cached_property

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.tokens import TokenCodec
from app.core.config import Settings
from app.domain.lockout import after_failure, is_locked
from app.domain.password import PasswordHasher, validate_password
from app.domain.qr import MIN_SECRET_LENGTH, QrCodec
from app.domain.roles import Role
from app.models import AuthEvent, User


class EmailTaken(Exception):
    pass


class CarrierRequired(Exception):
    pass


class LastSuperAdmin(Exception):
    pass


class UserNotFound(Exception):
    pass


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass
class Context:
    clock: Callable[[], datetime]
    hasher: PasswordHasher
    tokens: TokenCodec
    cookie_secure: bool = True
    qr: QrCodec | None = None

    @cached_property
    def dummy_hash(self) -> str:
        # Verified against when the email is unknown, so unknown and wrong-password look alike.
        return self.hasher.hash("dummy password for unknown users")


def context_for(settings: Settings, clock: Callable[[], datetime] = _now) -> Context:
    secret = settings.qr_secret.get_secret_value()
    return Context(
        qr=QrCodec(secret) if len(secret) >= MIN_SECRET_LENGTH else None,
        clock=clock,
        cookie_secure=settings.auth_cookie_secure,
        hasher=PasswordHasher(
            settings.auth_pepper.get_secret_value(),
            time_cost=settings.auth_argon_time_cost,
            memory_cost=settings.auth_argon_memory_cost,
            parallelism=settings.auth_argon_parallelism,
        ),
        tokens=TokenCodec(
            settings.auth_jwt_secret.get_secret_value(), settings.auth_token_ttl_minutes, clock
        ),
    )


def normalize_email(email: str) -> str:
    return email.strip().lower()


def audit_read(session: Session, ctx: Context, admin: User) -> None:
    """Record that an admin read personal data or metrics (CLAUDE.md: audit every admin action)."""
    _log(session, ctx, "admin_read", actor_id=admin.id)


def _log(
    session: Session,
    ctx: Context,
    event: str,
    *,
    user: User | None = None,
    actor_id: uuid.UUID | None = None,
) -> None:
    session.add(
        AuthEvent(
            at=ctx.clock(),
            event=event,
            user_id=user.id if user else None,
            actor_id=actor_id,
            role=user.role.value if user else None,
        )
    )


def _by_email(session: Session, email: str, *, lock: bool = False) -> User | None:
    q = select(User).where(User.email == normalize_email(email))
    return session.execute(q.with_for_update() if lock else q).scalar_one_or_none()


def create_user(
    session: Session,
    ctx: Context,
    *,
    email: str,
    password: str,
    display_name: str,
    role: Role,
    created_by: uuid.UUID | None = None,
    event: str | None = None,
    carrier: str | None = None,
) -> User:
    if role is Role.delivery and not carrier:
        raise CarrierRequired
    email = normalize_email(email)
    validate_password(password, email)
    user = User(
        id=uuid.uuid4(),
        email=email,
        password_hash=ctx.hasher.hash(password),
        role=role,
        display_name=display_name.strip(),
        carrier=carrier,
        is_active=True,
        failed_attempts=0,
        created_at=ctx.clock(),
        created_by=created_by,
    )
    try:
        with session.begin_nested():
            session.add(user)
    except IntegrityError as e:
        raise EmailTaken from e
    if event:
        _log(session, ctx, event, user=user, actor_id=created_by)
    return user


def authenticate(session: Session, ctx: Context, email: str, password: str) -> User | None:
    """Return the user on success. Every failure returns None (callers answer one generic 401)."""
    user = _by_email(session, email, lock=True)
    now = ctx.clock()
    if user is None:
        ctx.hasher.verify(ctx.dummy_hash, password)
        _log(session, ctx, "signin_fail")
        return None
    if is_locked(user.locked_until, now):
        ctx.hasher.verify(ctx.dummy_hash, password)  # same cost as every other failure
        _log(session, ctx, "signin_locked", user=user)
        return None
    ok = ctx.hasher.verify(user.password_hash, password)
    if not ok or not user.is_active:
        user.failed_attempts, user.locked_until = after_failure(user.failed_attempts, now)
        _log(session, ctx, "signin_fail", user=user)
        if user.locked_until is not None:
            _log(session, ctx, "signin_locked", user=user)
        return None
    user.failed_attempts, user.locked_until, user.last_login_at = 0, None, now
    if ctx.hasher.needs_rehash(user.password_hash):
        user.password_hash = ctx.hasher.hash(password)
    _log(session, ctx, "signin_ok", user=user)
    return user


def _super_admin_count(session: Session) -> int:
    # FOR UPDATE is not allowed with count(); lock the rows, then count them.
    q = select(User.id).where(User.role == Role.super_admin, User.is_active).with_for_update()
    return len(session.execute(q).all())


def _get(session: Session, user_id: uuid.UUID) -> User:
    user = (
        session.execute(select(User).where(User.id == user_id).with_for_update())
    ).scalar_one_or_none()
    if user is None:
        raise UserNotFound
    return user


def change_role(
    session: Session, ctx: Context, actor: User, user_id: uuid.UUID, role: Role
) -> User:
    user = _get(session, user_id)
    if role is Role.delivery and not user.carrier:
        raise CarrierRequired
    if user.role is Role.super_admin and role is not Role.super_admin and user.is_active:
        if _super_admin_count(session) <= 1:
            raise LastSuperAdmin
    user.role = role
    _log(session, ctx, "role_changed", user=user, actor_id=actor.id)
    return user


def set_active(
    session: Session, ctx: Context, actor: User, user_id: uuid.UUID, active: bool
) -> User:
    user = _get(session, user_id)
    if not active and user.is_active and user.role is Role.super_admin:
        if _super_admin_count(session) <= 1:
            raise LastSuperAdmin
    user.is_active = active
    _log(
        session,
        ctx,
        "user_activated" if active else "user_deactivated",
        user=user,
        actor_id=actor.id,
    )
    return user


def ensure_super_admin(session: Session, ctx: Context, email: str, password: str) -> bool:
    """Create the first super_admin if none exists. Returns True when one was created."""
    if _super_admin_count(session) > 0:
        return False
    create_user(
        session,
        ctx,
        email=email,
        password=password,
        display_name="Super admin",
        role=Role.super_admin,
        event="user_provisioned",
    )
    return True
