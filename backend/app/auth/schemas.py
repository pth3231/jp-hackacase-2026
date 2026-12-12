import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.domain.roles import Role


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str
    role: Role
    carrier: str | None
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class SignupIn(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a spoofed "role" field is a 422, not ignored

    email: EmailStr
    password: str = Field(max_length=256)
    display_name: DisplayName
    # shortcut: open driver sign-up for the demo (CLAUDE.md: public sign-up creates shippers only).
    # Privileged roles stay impossible here. Before launch, provision drivers via their carrier.
    role: Literal["shipper", "delivery"] = "shipper"
    carrier: str | None = Field(default=None, min_length=1, max_length=100)


class SigninIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=256)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"  # noqa: S105
    expires_in: int
    user: UserOut
