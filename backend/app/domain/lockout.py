from datetime import datetime, timedelta

MAX_ATTEMPTS = 5
LOCK_MINUTES = 15


def is_locked(locked_until: datetime | None, now: datetime) -> bool:
    return locked_until is not None and now < locked_until


def after_failure(failed_attempts: int, now: datetime) -> tuple[int, datetime | None]:
    """New (failed_attempts, locked_until) after one more bad password."""
    attempts = failed_attempts + 1
    if attempts >= MAX_ATTEMPTS:
        return 0, now + timedelta(minutes=LOCK_MINUTES)
    return attempts, None
