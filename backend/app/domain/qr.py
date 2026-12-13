"""The QR code holds only a signed shipment id and its validity window (no personal data)."""

import uuid
from datetime import datetime

import jwt

MIN_SECRET_LENGTH = 32
_AUDIENCE = "kaeribin-qr"  # a sign-in token is never a QR token, even with a shared secret


class QrError(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


class QrCodec:
    def __init__(self, secret: str) -> None:
        if len(secret) < MIN_SECRET_LENGTH:
            raise ValueError(f"qr secret must be at least {MIN_SECRET_LENGTH} characters")
        self._secret = secret

    def issue(self, shipment_id: uuid.UUID, *, not_before: datetime, expires: datetime) -> str:
        claims = {
            "sid": str(shipment_id),
            "aud": _AUDIENCE,
            "nbf": int(not_before.timestamp()),
            "exp": int(expires.timestamp()),
        }
        return jwt.encode(claims, self._secret, algorithm="HS256")

    def verify(self, token: str, now: datetime) -> uuid.UUID:
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=["HS256"],
                audience=_AUDIENCE,
                # The window is checked against our injectable clock below.
                options={"verify_exp": False, "verify_nbf": False, "require": ["exp", "nbf"]},
            )
            sid, nbf, exp = claims["sid"], claims["nbf"], claims["exp"]
            if not isinstance(sid, str) or not isinstance(nbf, int) or not isinstance(exp, int):
                raise QrError("invalid_token")
            shipment_id = uuid.UUID(sid)
        except (jwt.InvalidTokenError, KeyError, ValueError) as e:
            raise QrError("invalid_token") from e
        if now.timestamp() < nbf:
            raise QrError("not_yet_valid")
        if now.timestamp() >= exp:
            raise QrError("expired_token")
        return shipment_id
