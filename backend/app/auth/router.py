from fastapi import APIRouter, HTTPException, Response, status

from app.auth import service
from app.auth.deps import SESSION_COOKIE, Ctx, CurrentUser, Session
from app.auth.schemas import SigninIn, SignupIn, TokenOut, UserOut
from app.domain.password import PasswordPolicyError
from app.domain.roles import Role
from app.models import User

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _token(ctx: service.Context, user: User, response: Response) -> TokenOut:
    """Bearer token for native/admin apps; the same token as an HttpOnly cookie for the web app."""
    token = ctx.tokens.issue(user.id)
    ttl = int(ctx.tokens.ttl.total_seconds())
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=ttl,
        httponly=True,
        secure=ctx.cookie_secure,
        samesite="lax",  # blocks cross-site POSTs from carrying the cookie (CSRF)
    )
    return TokenOut(access_token=token, expires_in=ttl, user=UserOut.model_validate(user))


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(body: SignupIn, ctx: Ctx, session: Session, response: Response) -> TokenOut:
    """Public sign-up creates a shipper or (demo) a driver; ops roles come from a super_admin."""
    try:
        user = service.create_user(
            session,
            ctx,
            email=body.email,
            password=body.password,
            display_name=body.display_name,
            role=Role(body.role),
            event="signup",
            carrier=body.carrier if body.role == "delivery" else None,
        )
    except PasswordPolicyError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    except service.CarrierRequired as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Choose your carrier") from e
    except service.EmailTaken as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "Could not create this account") from e
    session.commit()
    return _token(ctx, user, response)


@router.post("/signin")
def signin(body: SigninIn, ctx: Ctx, session: Session, response: Response) -> TokenOut:
    user = service.authenticate(session, ctx, body.email, body.password)
    session.commit()  # failures are persisted too (counters, lockout, events)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    return _token(ctx, user, response)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/signout", status_code=status.HTTP_204_NO_CONTENT)
def signout(response: Response, ctx: Ctx) -> None:
    """Clears the cookie. Bearer tokens are stateless: the native apps just discard theirs."""
    response.delete_cookie(SESSION_COOKIE, httponly=True, secure=ctx.cookie_secure, samesite="lax")
