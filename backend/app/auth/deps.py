from collections.abc import Callable
from functools import lru_cache
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session as SqlSession

from app.auth.service import Context, context_for
from app.core.config import settings
from app.db.session import get_db
from app.domain.roles import ADMIN_ROLES, Role
from app.models import User

_bearer = HTTPBearer(auto_error=False)
SESSION_COOKIE = "kaeribin_session"


def _unauthorized() -> HTTPException:
    # Fresh per raise: re-raising one shared instance grows its traceback forever.
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, "Not authenticated", headers={"WWW-Authenticate": "Bearer"}
    )


@lru_cache
def _default_ctx() -> Context | None:
    try:
        return context_for(settings)
    except ValueError:  # secrets missing or too short
        return None


def get_ctx() -> Context:
    ctx = _default_ctx()
    if ctx is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Authentication is not configured")
    return ctx


Ctx = Annotated[Context, Depends(get_ctx)]
Session = Annotated[SqlSession, Depends(get_db)]


def current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    ctx: Ctx,
    session: Session,
    cookie: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> User:
    """Deny by default. The role is read from the DB each request, so role changes apply at once."""
    token = creds.credentials if creds is not None else cookie
    if token is None:
        raise _unauthorized()
    user_id = ctx.tokens.decode(token)
    if user_id is None:
        raise _unauthorized()
    user = session.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None or not user.is_active:
        raise _unauthorized()
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def require_roles(*allowed: Role) -> Callable[[User], User]:
    def dep(user: CurrentUser) -> User:
        if user.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Forbidden")
        return user

    return dep


AdminUser = Annotated[User, Depends(require_roles(*ADMIN_ROLES))]
SuperAdminUser = Annotated[User, Depends(require_roles(Role.super_admin))]
