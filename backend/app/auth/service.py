import asyncio
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import cached_property

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.tokens import TokenCodec
from app.config import Settings
from app.domain.lockout import after_failure, is_locked
from app.domain.password import PasswordHasher, validate_password
from app.domain.roles import Role
from app.models import AuthEvent, User


class EmailTaken(Exception):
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

    @cached_property
    def dummy_hash(self) -> str:
        # Verified against when the email is unknown, so unknown and wrong-password look alike.
        return self.hasher.hash("dummy password for unknown users")


def context_for(settings: Settings, clock: Callable[[], datetime] = _now) -> Context:
    return Context(
        clock=clock,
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


def _log(
    session: AsyncSession,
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


async def _by_email(session: AsyncSession, email: str, *, lock: bool = False) -> User | None:
    q = select(User).where(User.email == normalize_email(email))
    return (await session.execute(q.with_for_update() if lock else q)).scalar_one_or_none()


async def create_user(
    session: AsyncSession,
    ctx: Context,
    *,
    email: str,
    password: str,
    display_name: str,
    role: Role,
    created_by: uuid.UUID | None = None,
    event: str | None = None,
) -> User:
    email = normalize_email(email)
    validate_password(password, email)
    user = User(
        id=uuid.uuid4(),
        email=email,
        password_hash=await asyncio.to_thread(ctx.hasher.hash, password),
        role=role,
        display_name=display_name.strip(),
        is_active=True,
        failed_attempts=0,
        created_at=ctx.clock(),
        created_by=created_by,
    )
    try:
        async with session.begin_nested():
            session.add(user)
    except IntegrityError as e:
        raise EmailTaken from e
    if event:
        _log(session, ctx, event, user=user, actor_id=created_by)
    return user


async def authenticate(
    session: AsyncSession, ctx: Context, email: str, password: str
) -> User | None:
    """Return the user on success. Every failure returns None (callers answer one generic 401)."""
    user = await _by_email(session, email, lock=True)
    now = ctx.clock()
    if user is None:
        await asyncio.to_thread(ctx.hasher.verify, ctx.dummy_hash, password)
        _log(session, ctx, "signin_fail")
        return None
    if is_locked(user.locked_until, now):
        _log(session, ctx, "signin_locked", user=user)
        return None
    ok = await asyncio.to_thread(ctx.hasher.verify, user.password_hash, password)
    if not ok or not user.is_active:
        user.failed_attempts, user.locked_until = after_failure(user.failed_attempts, now)
        _log(session, ctx, "signin_fail", user=user)
        if user.locked_until is not None:
            _log(session, ctx, "signin_locked", user=user)
        return None
    user.failed_attempts, user.locked_until, user.last_login_at = 0, None, now
    if ctx.hasher.needs_rehash(user.password_hash):
        user.password_hash = await asyncio.to_thread(ctx.hasher.hash, password)
    _log(session, ctx, "signin_ok", user=user)
    return user


async def _super_admin_count(session: AsyncSession) -> int:
    # FOR UPDATE is not allowed with count(); lock the rows, then count them.
    q = select(User.id).where(User.role == Role.super_admin, User.is_active).with_for_update()
    return len((await session.execute(q)).all())


async def _get(session: AsyncSession, user_id: uuid.UUID) -> User:
    user = (
        await session.execute(select(User).where(User.id == user_id).with_for_update())
    ).scalar_one_or_none()
    if user is None:
        raise UserNotFound
    return user


async def change_role(
    session: AsyncSession, ctx: Context, actor: User, user_id: uuid.UUID, role: Role
) -> User:
    user = await _get(session, user_id)
    if user.role is Role.super_admin and role is not Role.super_admin and user.is_active:
        if await _super_admin_count(session) <= 1:
            raise LastSuperAdmin
    user.role = role
    _log(session, ctx, "role_changed", user=user, actor_id=actor.id)
    return user


async def set_active(
    session: AsyncSession, ctx: Context, actor: User, user_id: uuid.UUID, active: bool
) -> User:
    user = await _get(session, user_id)
    if not active and user.is_active and user.role is Role.super_admin:
        if await _super_admin_count(session) <= 1:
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


async def ensure_super_admin(
    session: AsyncSession, ctx: Context, email: str, password: str
) -> bool:
    """Create the first super_admin if none exists. Returns True when one was created."""
    if await _super_admin_count(session) > 0:
        return False
    await create_user(
        session,
        ctx,
        email=email,
        password=password,
        display_name="Super admin",
        role=Role.super_admin,
        event="user_provisioned",
    )
    return True
