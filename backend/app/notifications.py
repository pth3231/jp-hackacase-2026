"""Messages to the shipper: saved with the change that caused them, then pushed to LINE."""

import json
import logging
import urllib.request
import uuid
from collections.abc import Callable
from datetime import datetime
from functools import partial
from typing import Annotated

from fastapi import BackgroundTasks, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.dispatch import Notification

logger = logging.getLogger(__name__)

Push = Callable[[str], None]


def push_line(token: str, to: str, text: str) -> None:
    """Never raises: a failed push must not fail a booking or a scan."""
    request = urllib.request.Request(
        "https://api.line.me/v2/bot/message/push",
        data=json.dumps({"to": to, "messages": [{"type": "text", "text": text}]}).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=5):  # noqa: S310 - fixed https URL
            pass
    except OSError as error:
        logger.warning("LINE push failed: %s", type(error).__name__)


def line_pusher() -> Push | None:
    """None (nothing is sent) until both LINE variables are set."""
    token, to = settings.line_channel_access_token.get_secret_value(), settings.line_demo_user_id
    return partial(push_line, token, to) if token and to else None


Pusher = Annotated[Push | None, Depends(line_pusher)]


def notify(
    session: Session,
    background: BackgroundTasks,
    push: Push | None,
    user_id: uuid.UUID,
    shipment_id: uuid.UUID,
    message: str,
    now: datetime,
) -> None:
    """Call before committing. The push runs after the response, so only for saved changes."""
    same = select(Notification.id).where(
        Notification.shipment_id == shipment_id, Notification.message == message
    )
    if session.scalar(same) is not None:  # a retried booking
        return
    session.add(
        Notification(user_id=user_id, shipment_id=shipment_id, message=message, created_at=now)
    )
    if push is not None:
        background.add_task(push, message)
