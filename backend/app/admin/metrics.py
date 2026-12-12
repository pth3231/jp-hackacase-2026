from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from app.domain.roles import Role
from app.models import AuthEvent, User

TOKYO = ZoneInfo("Asia/Tokyo")
SIGNUP_DAYS = 14


class UsersMetrics(BaseModel):
    total: int
    active: int
    inactive: int
    by_role: dict[str, int]


class DayCount(BaseModel):
    date: str
    count: int


class SigninCounts(BaseModel):
    ok: int
    failed: int
    locked: int


class AuthMetrics(BaseModel):
    generated_at: datetime
    users: UsersMetrics
    never_signed_in: int
    locked_now: int
    signups_by_day: list[DayCount]
    signins_24h: SigninCounts
    signins_7d: SigninCounts
    failure_rate_24h: float | None
    active_users_7d: int
    role_changes_30d: int


async def _count(
    session: AsyncSession, *where: ColumnElement[bool] | InstrumentedAttribute[bool]
) -> int:
    q = select(func.count()).select_from(User).where(*where)
    return (await session.execute(q)).scalar_one()


async def _signins(session: AsyncSession, since: datetime) -> SigninCounts:
    q = select(AuthEvent.event, func.count()).where(AuthEvent.at >= since).group_by(AuthEvent.event)
    counts = dict((await session.execute(q)).all())
    return SigninCounts(
        ok=counts.get("signin_ok", 0),
        failed=counts.get("signin_fail", 0),
        locked=counts.get("signin_locked", 0),
    )


async def _events_since(session: AsyncSession, event: str, since: datetime) -> list[datetime]:
    q = select(AuthEvent.at).where(AuthEvent.event == event, AuthEvent.at >= since)
    return list((await session.execute(q)).scalars().all())


async def auth_metrics(session: AsyncSession, now: datetime) -> AuthMetrics:
    role_rows = (await session.execute(select(User.role, func.count()).group_by(User.role))).all()
    by_role = {r.value: 0 for r in Role}
    for role, n in role_rows:
        by_role[role.value] = n
    total = sum(by_role.values())
    active = await _count(session, User.is_active)

    today = now.astimezone(TOKYO).date()
    days = [today - timedelta(days=i) for i in range(SIGNUP_DAYS - 1, -1, -1)]
    signups = await _events_since(session, "signup", now - timedelta(days=SIGNUP_DAYS + 1))
    per_day = {d: 0 for d in days}
    for at in signups:
        d = at.astimezone(TOKYO).date()
        if d in per_day:
            per_day[d] += 1

    s24 = await _signins(session, now - timedelta(hours=24))
    attempts = s24.ok + s24.failed
    active_q = select(func.count(func.distinct(AuthEvent.user_id))).where(
        AuthEvent.event == "signin_ok", AuthEvent.at >= now - timedelta(days=7)
    )
    changes_q = select(func.count()).where(
        AuthEvent.event == "role_changed", AuthEvent.at >= now - timedelta(days=30)
    )
    return AuthMetrics(
        generated_at=now,
        users=UsersMetrics(total=total, active=active, inactive=total - active, by_role=by_role),
        never_signed_in=await _count(session, User.last_login_at.is_(None)),
        locked_now=await _count(session, User.locked_until > now),
        signups_by_day=[DayCount(date=d.isoformat(), count=c) for d, c in per_day.items()],
        signins_24h=s24,
        signins_7d=await _signins(session, now - timedelta(days=7)),
        failure_rate_24h=round(s24.failed / attempts, 4) if attempts else None,
        active_users_7d=(await session.execute(active_q)).scalar_one(),
        role_changes_30d=(await session.execute(changes_q)).scalar_one(),
    )
