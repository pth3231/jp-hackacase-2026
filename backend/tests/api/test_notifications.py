import json
import urllib.request
from collections.abc import Iterator

import pytest

from app.main import app
from app.notifications import line_pusher, push_line
from tests.api.conftest import Env
from tests.api.test_orders import setup
from tests.api.test_scans import book, driver, scan

pytestmark = pytest.mark.docker


@pytest.fixture
def pushed(env: Env) -> Iterator[list[str]]:
    """LINE is the external boundary: collect what would be sent."""
    sent: list[str] = []
    app.dependency_overrides[line_pusher] = lambda: sent.append
    yield sent


async def inbox(env: Env, who: dict[str, str]) -> list[str]:
    res = await env.client.get("/api/notifications", headers=who)
    assert res.status_code == 200, res.text
    return [n["message"] for n in res.json()]


async def test_shipper_is_told_of_booking_pickup_and_delivery(env: Env, pushed: list[str]) -> None:
    shipper, sh = await book(env)
    who = await driver(env, "T-001")
    env.clock.advance(minutes=1)  # the fake clock stands still; newest first needs real gaps
    await scan(env, who, sh["qr_token"], "pickup")
    env.clock.advance(minutes=5)
    await scan(env, who, sh["qr_token"], "delivery")

    messages = await inbox(env, shipper)
    assert [m.split(": ", 1)[1] for m in messages] == ["delivered", "picked up", "booked"]
    assert pushed == messages[::-1]
    assert await inbox(env, who) == []


async def test_a_retried_booking_and_a_rejected_scan_send_nothing_new(
    env: Env, pushed: list[str]
) -> None:
    headers, body = await setup(env)
    first = await env.client.post("/api/shipments", headers=headers, json=body)
    again = await env.client.post("/api/shipments", headers=headers, json=body)
    assert first.json()["id"] == again.json()["id"]
    who = await driver(env, "T-001")
    await scan(env, who, first.json()["qr_token"], "delivery")

    assert len(pushed) == len(await inbox(env, headers)) == 1


def test_push_sends_the_message_to_the_demo_user(monkeypatch: pytest.MonkeyPatch) -> None:
    requests: list[urllib.request.Request] = []

    def urlopen(request: urllib.request.Request, timeout: float) -> object:
        requests.append(request)
        raise OSError("LINE is down")

    monkeypatch.setattr(urllib.request, "urlopen", urlopen)

    push_line("channel-token", "U123", "KB-1: booked")  # a failed push must not raise

    assert requests[0].full_url == "https://api.line.me/v2/bot/message/push"
    assert requests[0].get_header("Authorization") == "Bearer channel-token"
    assert isinstance(requests[0].data, bytes)
    assert json.loads(requests[0].data) == {
        "to": "U123",
        "messages": [{"type": "text", "text": "KB-1: booked"}],
    }
