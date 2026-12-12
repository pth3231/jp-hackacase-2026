from fastapi import APIRouter, HTTPException, status

from app.auth import service
from app.auth.deps import Ctx, CurrentUser, Session
from app.auth.schemas import SigninIn, SignupIn, TokenOut, UserOut
from app.domain.password import PasswordPolicyError
from app.domain.roles import Role
from app.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _token(ctx: service.Context, user: User) -> TokenOut:
    return TokenOut(
        access_token=ctx.tokens.issue(user.id),
        expires_in=int(ctx.tokens.ttl.total_seconds()),
        user=UserOut.model_validate(user),
    )


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def signup(body: SignupIn, ctx: Ctx, session: Session) -> TokenOut:
    """Public sign-up always creates a shipper. Other roles are provisioned by a super_admin."""
    try:
        user = await service.create_user(
            session,
            ctx,
            email=body.email,
            password=body.password,
            display_name=body.display_name,
            role=Role.shipper,
            event="signup",
        )
    except PasswordPolicyError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    except service.EmailTaken as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "Could not create this account") from e
    await session.commit()
    return _token(ctx, user)


@router.post("/signin")
async def signin(body: SigninIn, ctx: Ctx, session: Session) -> TokenOut:
    user = await service.authenticate(session, ctx, body.email, body.password)
    await session.commit()  # failures are persisted too (counters, lockout, events)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    return _token(ctx, user)


@router.get("/me")
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
