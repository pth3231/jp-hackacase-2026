import hashlib
import hmac

from argon2 import PasswordHasher as _Argon2
from argon2.exceptions import InvalidHashError, VerificationError

MIN_LENGTH = 10
MAX_LENGTH = 128
MIN_PEPPER_LENGTH = 32


class PasswordPolicyError(ValueError):
    """The password does not meet the policy (message is safe to show the user)."""


def validate_password(password: str, email: str) -> None:
    if not MIN_LENGTH <= len(password) <= MAX_LENGTH:
        raise PasswordPolicyError(f"Use {MIN_LENGTH} to {MAX_LENGTH} characters.")
    if len(set(password)) < 5:
        raise PasswordPolicyError("Use a more varied password.")
    if password.lower() == email.lower():
        raise PasswordPolicyError("The password must not be your email address.")


class PasswordHasher:
    """argon2id with a random per-hash salt, plus a server-side pepper.

    The pepper is applied as HMAC-SHA256(pepper, password) before argon2, so it never lives in the
    database. Rotating it invalidates every stored hash (see docs: pepper rotation is a TODO).
    """

    def __init__(
        self, pepper: str, *, time_cost: int = 3, memory_cost: int = 65536, parallelism: int = 4
    ) -> None:
        if len(pepper) < MIN_PEPPER_LENGTH:
            raise ValueError(f"pepper must be at least {MIN_PEPPER_LENGTH} characters")
        self._pepper = pepper.encode()
        self._argon = _Argon2(time_cost=time_cost, memory_cost=memory_cost, parallelism=parallelism)

    def _peppered(self, password: str) -> str:
        return hmac.new(self._pepper, password.encode(), hashlib.sha256).hexdigest()

    def hash(self, password: str) -> str:
        return self._argon.hash(self._peppered(password))

    def verify(self, stored: str, password: str) -> bool:
        try:
            return self._argon.verify(stored, self._peppered(password))
        except (VerificationError, InvalidHashError):
            return False

    def needs_rehash(self, stored: str) -> bool:
        return self._argon.check_needs_rehash(stored)
