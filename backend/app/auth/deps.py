from collections.abc import AsyncIterator, Callable
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.service import Context
from app.domain.roles import ADMIN_ROLES, Role
from app.models import User

_bearer = HTTPBearer(auto_error=False)
UNAUTHORIZED = HTTPException(
    status.HTTP_401_UNAUTHORIZED, "Not authenticated", headers={"WWW-Authenticate": "Bearer"}
)


def get_ctx(request: Request) -> Context:
    ctx: Context | None = request.app.state.ctx
    if ctx is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Authentication is not configured")
    return ctx


async def get_session(request: Request) -> AsyncIterator[AsyncSession]:
    async with request.app.state.sessions() as session:
        yield session


Ctx = Annotated[Context, Depends(get_ctx)]
Session = Annotated[AsyncSession, Depends(get_session)]


async def current_user(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    ctx: Ctx,
    session: Session,
) -> User:
    """Deny by default. The role is read from the DB each request, so role changes apply at once."""
    if creds is None:
        raise UNAUTHORIZED
    user_id = ctx.tokens.decode(creds.credentials)
    if user_id is None:
        raise UNAUTHORIZED
    user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or not user.is_active:
        raise UNAUTHORIZED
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
