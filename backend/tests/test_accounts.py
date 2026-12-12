from collections.abc import Iterator
from uuid import UUID, uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, DateTime, Engine, event, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import User, UserIdentity
from app.repositories.user import UserRepository

pytestmark = pytest.mark.docker


@pytest.fixture(scope="module")
def database(migration_target: tuple[Config, Connection]) -> Engine:
    cfg, connection = migration_target
    command.upgrade(cfg, "head")
    engine = connection.engine
    assert {"users", "user_identities"} <= set(inspect(engine).get_table_names())
    return engine


@pytest.fixture
def db(database: Engine) -> Iterator[Session]:
    with Session(database) as session:
        yield session


def shipper() -> User:
    return User(username="Alice", email="Alice@example.org", display_name="Alice", role="shipper")


def test_account_roundtrip(db: Session) -> None:
    repo = UserRepository(db)
    user = repo.create(shipper())
    assert isinstance(user.id, UUID)
    uid = user.id
    db.expunge_all()
    stored = repo.get_by_id(uid)
    assert stored is not None and stored.display_name == "Alice"
    assert repo.get_by_username("  ALICE ") is stored
    assert repo.get_by_email(" alice@EXAMPLE.org ") is stored
    assert stored.is_active and stored.password_hash is None
    assert stored.failed_login_attempts == 0 and stored.auth_version == 1
    assert stored.created_at.utcoffset() is not None
    before = stored.updated_at
    stored.display_name = "Changed"
    db.flush()
    db.refresh(stored)
    assert stored.updated_at > before and stored.updated_at.utcoffset() is not None
    db.rollback()
    assert repo.get_by_id(uid) is None


@pytest.mark.parametrize(
    ("username", "email"),
    [
        (" alice ", "other@example.org"),
        ("bob", " ALICE@EXAMPLE.ORG "),
        ("ALICE", "other@example.org"),
        (" Alice ", "other@example.org"),
        ("bob", " Alice@example.org "),
        ("bob", "ALICE@EXAMPLE.ORG"),
    ],
)
def test_normalized_uniqueness(db: Session, username: str, email: str) -> None:
    UserRepository(db).create(shipper())
    with pytest.raises(IntegrityError, match="uq_users_"):
        db.execute(
            text(
                "INSERT INTO users(username,email,display_name,role) "
                "VALUES (:u,:e,'Other','shipper')"
            ),
            {"u": username, "e": email},
        )


@pytest.mark.parametrize(
    ("role", "admin", "approval", "constraint"),
    [
        ("delivery_agent", "ops_manager", "pending", "ck_users_admin_consistency"),
        ("admin", "super_admin", "pending", "ck_users_approval_consistency"),
        ("unknown", None, None, "ck_users_role"),
        ("admin", None, None, "ck_users_admin_consistency"),
        ("admin", "owner", None, "ck_users_admin_role"),
        ("shipper", "ops_viewer", None, "ck_users_admin_consistency"),
        ("delivery_agent", None, None, "ck_users_approval_consistency"),
        ("delivery_agent", None, "invalid", "ck_users_approval_status"),
        ("shipper", None, "approved", "ck_users_approval_consistency"),
    ],
)
def test_invalid_roles(
    db: Session, role: str, admin: str | None, approval: str | None, constraint: str
) -> None:
    user = shipper()
    user.role, user.admin_role, user.approval_status = role, admin, approval
    with pytest.raises(IntegrityError, match=constraint):
        UserRepository(db).create(user)


@pytest.mark.parametrize("approval", ["approved", "pending", "rejected"])
def test_agent(db: Session, approval: str) -> None:
    user = shipper()
    user.role = "delivery_agent"
    user.approval_status = approval
    UserRepository(db).create(user)
    db.refresh(user)
    assert user.approval_status == approval


@pytest.mark.parametrize("level", ["ops_viewer", "ops_manager", "super_admin"])
def test_admin(db: Session, level: str) -> None:
    user = shipper()
    user.role = "admin"
    user.admin_role = level
    assert UserRepository(db).create(user).admin_role == level


def test_failed_attempts(db: Session) -> None:
    user = shipper()
    user.failed_login_attempts = -1
    with pytest.raises(IntegrityError, match="ck_users_failed"):
        UserRepository(db).create(user)


def test_identity(db: Session) -> None:
    repo = UserRepository(db)
    user = repo.create(shipper())

    def identity(issuer: str, uid: UUID) -> UserIdentity:
        return UserIdentity(user_id=uid, issuer=issuer, subject="abc")

    linked = repo.create_identity(identity("line", user.id))
    assert isinstance(linked.id, UUID) and linked.created_at.utcoffset() is not None
    assert repo.get_identity("line", "abc") is linked and linked.user_id == user.id
    assert repo.get_identity("line", "ABC") is None
    repo.create_identity(identity("oidc", user.id))
    other = repo.create(
        User(username="other", email="other@example.org", display_name="Other", role="shipper")
    )
    with pytest.raises(IntegrityError, match="uq_user_identities"):
        repo.create_identity(identity("line", other.id))


def test_missing_owner(db: Session) -> None:
    with pytest.raises(IntegrityError, match="fk_user_identities"):
        UserRepository(db).create_identity(
            UserIdentity(user_id=uuid4(), issuer="line", subject="abc")
        )


def test_timestamps(database: Engine) -> None:
    for table in ("users", "user_identities"):
        for column in inspect(database).get_columns(table):
            if column["name"].endswith(("_at", "_until")):
                assert isinstance(column["type"], DateTime) and column["type"].timezone


@pytest.mark.parametrize("field", ["username", "email", "display_name"])
@pytest.mark.parametrize("value", ["", "   ", "\t\n "])
def test_nonblank_account_fields(db: Session, field: str, value: str) -> None:
    values = dict(username="Alice", email="alice@example.org", display_name="Alice")
    values[field] = value
    with pytest.raises(IntegrityError, match=f"ck_users_{field}_nonblank"):
        db.execute(
            text(
                "INSERT INTO users(username,email,display_name,role) "
                "VALUES (:username,:email,:display_name,'shipper')"
            ),
            values,
        )


@pytest.mark.parametrize("field", ["username", "email"])
@pytest.mark.parametrize("boundary", ["\tAlice", "Alice\n", " \rAlice "])
def test_control_whitespace_boundaries(db: Session, field: str, boundary: str) -> None:
    user = shipper()
    setattr(user, field, boundary)
    with pytest.raises(IntegrityError, match=f"ck_users_{field}_nonblank"):
        UserRepository(db).create(user)


@pytest.mark.parametrize("field", ["issuer", "subject"])
@pytest.mark.parametrize("value", ["", "   ", "\t\n "])
def test_nonblank_identity(db: Session, field: str, value: str) -> None:
    repo = UserRepository(db)
    owner = repo.create(shipper())
    identity = UserIdentity(user_id=owner.id, issuer="line", subject="opaque")
    setattr(identity, field, value)
    with pytest.raises(IntegrityError, match=f"ck_user_identities_{field}_nonblank"):
        repo.create_identity(identity)


@pytest.mark.parametrize("detach", [False, True])
def test_create_identity_rejects_reassignment(db: Session, detach: bool) -> None:
    repo = UserRepository(db)
    owner = repo.create(shipper())
    other = repo.create(
        User(username="Bob", email="bob@example.org", display_name="Bob", role="shipper")
    )
    linked = repo.create_identity(UserIdentity(user_id=owner.id, issuer="line", subject="opaque"))
    if detach:
        db.expunge(linked)
    linked.user_id = other.id
    with pytest.raises(ValueError, match="new identity"):
        repo.create_identity(linked)
    db.flush()
    db.expire_all()
    found = repo.get_identity("line", "opaque")
    assert found is not None and found.user_id == owner.id


def test_create_requires_new_user(db: Session) -> None:
    repo = UserRepository(db)
    user = repo.create(shipper())
    with pytest.raises(ValueError, match="new user"):
        repo.create(user)


@pytest.mark.parametrize("version", [0, -1])
def test_invalid_auth_version(db: Session, version: int) -> None:
    with pytest.raises(IntegrityError, match="ck_users_auth_version"):
        db.execute(
            text(
                "INSERT INTO users(username,email,display_name,role,auth_version) "
                "VALUES ('Alice','alice@example.org','Alice','shipper',:version)"
            ),
            {"version": version},
        )


def test_null_role(db: Session) -> None:
    with pytest.raises(IntegrityError, match='null value in column "role"'):
        db.execute(
            text(
                "INSERT INTO users(username,email,display_name,role) "
                "VALUES ('Alice','alice@example.org','Alice',NULL)"
            )
        )


def test_identity_namespace_and_rollback(db: Session) -> None:
    repo = UserRepository(db)
    user = repo.create(shipper())
    for issuer, subject in [("line", "abc"), ("line", "ABC"), ("LINE", "abc"), ("oidc", "abc")]:
        linked = repo.create_identity(UserIdentity(user_id=user.id, issuer=issuer, subject=subject))
        assert repo.get_identity(issuer, subject) is linked
    db.rollback()
    assert repo.get_identity("line", "abc") is None


@pytest.mark.parametrize(
    ("field", "trigger"),
    [
        ("user_id", "lookup"),
        ("user_id", "flush"),
        ("user_id", "write"),
        ("issuer", "flush"),
        ("subject", "flush"),
    ],
)
def test_identity_immutable_before_update(db: Session, field: str, trigger: str) -> None:
    repo = UserRepository(db)
    owner = repo.create(shipper())
    other = repo.create(
        User(username="Bob", email="bob@example.org", display_name="Bob", role="shipper")
    )
    identity = repo.create_identity(UserIdentity(user_id=owner.id, issuer="line", subject="abc"))
    key = identity.id
    original = (owner.id, identity.issuer, identity.subject)
    updates = 0

    def observe_sql(conn: Connection, cursor: object, statement: str, *args: object) -> None:
        nonlocal updates
        if statement.lstrip().upper().startswith("UPDATE USER_IDENTITIES"):
            updates += 1

    connection = db.connection()
    event.listen(connection, "before_cursor_execute", observe_sql)
    rejected = False
    try:
        # Keep the original row outside the savepoint so it can be reloaded after failure.
        with db.begin_nested():
            setattr(identity, field, other.id if field == "user_id" else "changed")
            if trigger == "lookup":
                repo.get_by_username("Alice")
            elif trigger == "write":
                repo.create(
                    User(
                        username="Eve", email="eve@example.org", display_name="Eve", role="shipper"
                    )
                )
            else:
                db.flush()
    except ValueError as exc:
        assert "immutable" in str(exc)
        rejected = True
    finally:
        event.remove(connection, "before_cursor_execute", observe_sql)

    db.expire_all()
    stored = db.get(UserIdentity, key)
    assert stored is not None
    unchanged = (stored.user_id, stored.issuer, stored.subject) == original
    assert (updates, unchanged, rejected) == (0, True, True)
    assert repo.get_by_username("Eve") is None


@pytest.mark.parametrize("kind", ["user", "identity"])
@pytest.mark.parametrize("state", ["pending", "detached"])
def test_create_rejection_requires_caller_rollback(db: Session, kind: str, state: str) -> None:
    repo = UserRepository(db)
    owner = repo.create(shipper())
    owner_id = owner.id
    point = db.begin_nested()
    user = User(username="Bob", email="bob@example.org", display_name="Bob", role="shipper")
    identity = UserIdentity(user_id=owner_id, issuer="line", subject="test")
    candidate = user if kind == "user" else identity
    db.add(candidate)
    if state == "detached":
        db.flush()
        db.expunge(candidate)
    unrelated = User(username="Eve", email="eve@example.org", display_name="Eve", role="shipper")
    db.add(unrelated)
    with pytest.raises(ValueError, match=f"new {kind}"):
        if kind == "user":
            repo.create(user)
        else:
            repo.create_identity(identity)

    assert unrelated in db.new and point.is_active
    current = inspect(user) if kind == "user" else inspect(identity)
    assert current.pending if state == "pending" else current.detached
    point.rollback()
    db.expire_all()
    assert repo.get_by_id(owner_id) is not None
    assert repo.get_by_username("Bob") is None
    assert repo.get_by_username("Eve") is None
    assert repo.get_identity("line", "test") is None
    fresh = repo.create_identity(UserIdentity(user_id=owner_id, issuer="line", subject="test"))
    assert repo.get_identity("line", "test") is fresh
