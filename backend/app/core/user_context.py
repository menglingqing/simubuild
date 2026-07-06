from typing import TypedDict


class UserProfile(TypedDict):
    user_id: str
    name: str
    role: str
    role_label: str


CURRENT_USER_PROFILE: UserProfile = {
    "user_id": "u_lingqing_meng",
    "name": "lingqing meng",
    "role": "merchandise_planner",
    "role_label": "商品企划",
}


def get_current_user_profile() -> UserProfile:
    """Return the fixed account profile until real auth is wired in."""
    return CURRENT_USER_PROFILE
