from __future__ import annotations

from fastapi import Depends, Header, HTTPException

from .database import get_connection, row_to_dict


def get_current_user_id(x_user_id: int | None = Header(default=None)) -> int:
    return x_user_id or 1


def require_role(*roles: str):
    def dependency(user_id: int = Depends(get_current_user_id)) -> dict:
        with get_connection() as connection:
            row = connection.execute(
                "SELECT id, username, display_name, role, is_active FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Unknown user")
        user = row_to_dict(row)
        if not user["is_active"]:
            raise HTTPException(status_code=403, detail="User is disabled")
        if roles and user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Permission denied")
        return user

    return dependency
