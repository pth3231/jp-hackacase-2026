import uuid

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import func, select

from app.admin.metrics import AuthMetrics, auth_metrics
from app.auth import service
from app.auth.deps import AdminUser, Ctx, Session, SuperAdminUser
from app.auth.schemas import DisplayName, UserOut
from app.domain.password import PasswordPolicyError
from app.domain.roles import Role
from app.models import User

router = APIRouter(prefix="/api/admin", tags=["admin"])


class ProvisionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(max_length=256)
    display_name: DisplayName
    role: Role
    carrier: str | None = Field(default=None, min_length=1, max_length=100)


class RoleIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Role


class ActiveIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool


class UserPage(BaseModel):
    items: list[UserOut]
    total: int


@router.post("/users", status_code=status.HTTP_201_CREATED)
def provision_user(body: ProvisionIn, actor: SuperAdminUser, ctx: Ctx, session: Session) -> UserOut:
    try:
        user = service.create_user(
            session,
            ctx,
            email=body.email,
            password=body.password,
            display_name=body.display_name,
            role=body.role,
            created_by=actor.id,
            event="user_provisioned",
            carrier=body.carrier,
        )
    except PasswordPolicyError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    except service.CarrierRequired as e:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "A driver needs a carrier"
        ) from e
    except service.EmailTaken as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "Could not create this account") from e
    session.commit()
    return UserOut.model_validate(user)


@router.get("/users")
def list_users(
    admin: AdminUser,
    ctx: Ctx,
    session: Session,
    role: Role | None = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> UserPage:
    service.audit_read(session, ctx, admin)
    session.commit()
    base = select(User)
    count = select(func.count()).select_from(User)
    if role is not None:
        base, count = base.where(User.role == role), count.where(User.role == role)
    rows = (
        session.execute(base.order_by(User.created_at, User.id).limit(limit).offset(offset))
    ).scalars()
    return UserPage(
        items=[UserOut.model_validate(u) for u in rows],
        total=(session.execute(count)).scalar_one(),
    )


@router.patch("/users/{user_id}/role")
def set_role(
    user_id: uuid.UUID, body: RoleIn, actor: SuperAdminUser, ctx: Ctx, session: Session
) -> UserOut:
    try:
        user = service.change_role(session, ctx, actor, user_id, body.role)
    except service.UserNotFound as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found") from e
    except service.CarrierRequired as e:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "A driver needs a carrier"
        ) from e
    except service.LastSuperAdmin as e:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "At least one active super_admin is required"
        ) from e
    session.commit()
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}/active")
def set_active(
    user_id: uuid.UUID, body: ActiveIn, actor: SuperAdminUser, ctx: Ctx, session: Session
) -> UserOut:
    try:
        user = service.set_active(session, ctx, actor, user_id, body.is_active)
    except service.UserNotFound as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found") from e
    except service.LastSuperAdmin as e:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "At least one active super_admin is required"
        ) from e
    session.commit()
    return UserOut.model_validate(user)


@router.get("/metrics/auth")
def auth_metrics_endpoint(admin: AdminUser, ctx: Ctx, session: Session) -> AuthMetrics:
    service.audit_read(session, ctx, admin)
    session.commit()
    return auth_metrics(session, ctx.clock())
