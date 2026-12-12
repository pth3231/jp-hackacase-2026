import pytest

from app.domain.roles import ADMIN_ROLES, Role, can_assign_role, is_admin


def test_admin_family_is_the_three_ops_roles() -> None:
    assert {Role.ops_viewer, Role.ops_manager, Role.super_admin} == ADMIN_ROLES
    assert is_admin(Role.ops_viewer) and not is_admin(Role.shipper) and not is_admin(Role.delivery)


@pytest.mark.parametrize("target", list(Role))
def test_only_super_admin_assigns_any_role(target: Role) -> None:
    assert can_assign_role(Role.super_admin, target)
    for actor in (Role.shipper, Role.delivery, Role.ops_viewer, Role.ops_manager):
        assert not can_assign_role(actor, target)
