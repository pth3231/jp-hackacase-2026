import pytest

from app.domain.password import PasswordHasher, PasswordPolicyError, validate_password

PEPPER = "p" * 40  # noqa: S105
FAST = {"time_cost": 1, "memory_cost": 8, "parallelism": 1}


def hasher(pepper: str = PEPPER) -> PasswordHasher:
    return PasswordHasher(pepper, **FAST)


def test_hash_verifies_and_is_not_the_plaintext() -> None:
    h = hasher().hash("correct horse battery")
    assert "correct horse" not in h
    assert h.startswith("$argon2id$")
    assert hasher().verify(h, "correct horse battery")


def test_wrong_password_fails() -> None:
    h = hasher().hash("correct horse battery")
    assert not hasher().verify(h, "correct horse batterX")


def test_same_password_hashes_differently_per_call_because_of_the_salt() -> None:
    assert hasher().hash("correct horse battery") != hasher().hash("correct horse battery")


def test_different_pepper_cannot_verify() -> None:
    h = hasher().hash("correct horse battery")
    assert not hasher("q" * 40).verify(h, "correct horse battery")


def test_short_pepper_is_rejected() -> None:
    with pytest.raises(ValueError, match="pepper"):
        PasswordHasher("short", **FAST)


def test_malformed_hash_verifies_false_instead_of_raising() -> None:
    assert not hasher().verify("not-a-hash", "whatever password")


def test_needs_rehash_when_parameters_are_weaker_than_current() -> None:
    old = PasswordHasher(PEPPER, time_cost=1, memory_cost=8, parallelism=1).hash(
        "correct horse battery"
    )
    stronger = PasswordHasher(PEPPER, time_cost=2, memory_cost=8, parallelism=1)
    assert stronger.needs_rehash(old)
    assert not stronger.needs_rehash(stronger.hash("correct horse battery"))


@pytest.mark.parametrize("pw", ["short", "a" * 9, "x" * 129, "aaaaaaaaaaaa", "user@example.com"])
def test_policy_rejects_weak_passwords(pw: str) -> None:
    with pytest.raises(PasswordPolicyError):
        validate_password(pw, email="user@example.com")


def test_policy_accepts_a_reasonable_passphrase() -> None:
    validate_password("purple tractor window 42", email="user@example.com")
