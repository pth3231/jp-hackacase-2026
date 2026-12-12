import uuid
from collections.abc import Callable
from datetime import datetime, timedelta

import jwt

MIN_SECRET_LENGTH = 32


class TokenCodec:
    """HS256 access tokens. Expiry is checked against our clock (injectable for tests)."""

    def __init__(self, secret: str, ttl_minutes: int, clock: Callable[[], datetime]) -> None:
        if len(secret) < MIN_SECRET_LENGTH:
            raise ValueError(f"jwt secret must be at least {MIN_SECRET_LENGTH} characters")
        self._secret = secret
        self.ttl = timedelta(minutes=ttl_minutes)
        self._clock = clock

    def issue(self, user_id: uuid.UUID) -> str:
        now = self._clock()
        claims = {
            "sub": str(user_id),
            "iat": int(now.timestamp()),
            "exp": int((now + self.ttl).timestamp()),
            "jti": uuid.uuid4().hex,
        }
        return jwt.encode(claims, self._secret, algorithm="HS256")

    def decode(self, token: str) -> uuid.UUID | None:
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=["HS256"],
                options={"verify_exp": False, "verify_iat": False, "require": ["exp", "sub"]},
            )
            exp, sub = claims["exp"], claims["sub"]
            if not isinstance(exp, int) or not isinstance(sub, str):
                return None
            if self._clock().timestamp() >= exp:
                return None
            return uuid.UUID(sub)
        except (jwt.PyJWTError, ValueError):
            return None
