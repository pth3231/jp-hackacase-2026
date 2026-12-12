from datetime import UTC, datetime, timedelta

from app.domain.lockout import LOCK_MINUTES, MAX_ATTEMPTS, after_failure, is_locked

NOW = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)


def test_not_locked_without_a_lock_time() -> None:
    assert not is_locked(None, NOW)


def test_locked_until_the_lock_time_passes() -> None:
    until = NOW + timedelta(minutes=5)
    assert is_locked(until, NOW)
    assert not is_locked(until, until)


def test_failures_below_the_limit_only_count() -> None:
    assert after_failure(0, NOW) == (1, None)
    assert after_failure(MAX_ATTEMPTS - 2, NOW) == (MAX_ATTEMPTS - 1, None)


def test_the_limit_locks_and_resets_the_counter() -> None:
    attempts, until = after_failure(MAX_ATTEMPTS - 1, NOW)
    assert attempts == 0
    assert until == NOW + timedelta(minutes=LOCK_MINUTES)
