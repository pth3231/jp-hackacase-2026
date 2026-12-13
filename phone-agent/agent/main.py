import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, ConfigDict, Field

from agent.backend import Backend
from agent.dialogue import GREETING, Call

PAGE = Path(__file__).with_name("call.html")
MAX_CALLS = 50  # shortcut: calls live in memory; move them out if this ever runs as two processes


class Nothing(BaseModel):
    """An empty JSON body: browsers must preflight it, so other sites cannot start calls."""

    model_config = ConfigDict(extra="forbid")


class Said(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=500)


class Reply(BaseModel):
    reply: str


class Started(Reply):
    id: str


def create_app(backend: Backend) -> FastAPI:
    app = FastAPI(title="kaeribin phone agent")
    # A rebound DNS name reaches this machine under its own host name: refuse all but ours.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    calls: dict[str, Call] = {}

    @app.get("/", response_class=HTMLResponse)
    def page() -> str:
        return PAGE.read_text(encoding="utf-8")

    @app.post("/calls")
    def start(_: Nothing) -> Started:
        while len(calls) >= MAX_CALLS:
            del calls[next(iter(calls))]
        call_id = str(uuid.uuid4())
        calls[call_id] = Call(backend)
        return Started(id=call_id, reply=GREETING)

    @app.post("/calls/{call_id}")
    def hear(call_id: str, said: Said) -> Reply:
        call = calls.get(call_id)
        if call is None:
            raise HTTPException(404, "No such call")
        return Reply(reply=call.hear(said.text))

    return app
