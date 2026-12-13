import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.domain.qr import QrCodec, QrError

SECRET = "qr-secret-" + "q" * 30  # noqa: S105
NOW = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)
ID = uuid.UUID(int=7)
DAY = timedelta(days=1)


def issue(codec: QrCodec) -> str:
    return codec.issue(ID, not_before=NOW, expires=NOW + DAY)


def reason(token: str, at: datetime = NOW) -> str:
    with pytest.raises(QrError) as raised:
        QrCodec(SECRET).verify(token, at)
    return raised.value.reason


def test_token_is_stable_and_carries_only_the_shipment_id() -> None:
    codec = QrCodec(SECRET)
    assert issue(codec) == issue(codec)
    assert codec.verify(issue(codec), NOW) == ID
    claims = jwt.decode(issue(codec), options={"verify_signature": False})
    assert set(claims) == {"sid", "aud", "nbf", "exp"}


def test_token_is_valid_only_inside_its_window() -> None:
    token = issue(QrCodec(SECRET))
    assert reason(token, NOW - timedelta(seconds=1)) == "expired_token"
    assert reason(token, NOW + DAY) == "expired_token"


def test_forged_and_foreign_tokens_are_rejected() -> None:
    header, payload, signature = issue(QrCodec(SECRET)).split(".")
    flipped = ("A" if signature[0] != "A" else "B") + signature[1:]
    assert reason(f"{header}.{payload}.{flipped}") == "invalid_token"
    assert reason(issue(QrCodec("other-secret-" + "z" * 30))) == "invalid_token"
    access = jwt.encode({"sub": str(ID), "exp": 2**31}, SECRET, algorithm="HS256")
    assert reason(access) == "invalid_token"


def test_short_secret_is_refused() -> None:
    with pytest.raises(ValueError, match="32"):
        QrCodec("short")
