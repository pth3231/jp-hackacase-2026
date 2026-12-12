from enum import StrEnum


class Role(StrEnum):
    shipper = "shipper"
    delivery = "delivery"  # the driver role (frontend/mobile)
    ops_viewer = "ops_viewer"
    ops_manager = "ops_manager"
    super_admin = "super_admin"


# "admin" in the product language = these three ops roles.
ADMIN_ROLES: frozenset[Role] = frozenset({Role.ops_viewer, Role.ops_manager, Role.super_admin})


def is_admin(role: Role) -> bool:
    return role in ADMIN_ROLES


def can_assign_role(actor: Role, target: Role) -> bool:
    """Only a super_admin provisions accounts or changes roles (any target role)."""
    return actor is Role.super_admin
