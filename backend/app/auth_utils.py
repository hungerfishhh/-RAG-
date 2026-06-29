from __future__ import annotations

import hashlib
import hmac

ALGORITHM = "pbkdf2_sha256"
ITERATIONS = 120_000


def _salt_for(username: str) -> str:
    normalized = username.strip().lower()
    return f"real-estate-rag-sales:{normalized}"


def hash_password(password: str, username: str) -> str:
    salt = _salt_for(username)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), ITERATIONS)
    return f"{ALGORITHM}${ITERATIONS}${salt}${digest.hex()}"


def verify_password(password: str, username: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    parts = password_hash.split("$", 3)
    if len(parts) != 4 or parts[0] != ALGORITHM:
        return False
    try:
        iterations = int(parts[1])
    except ValueError:
        return False
    _, _, salt, expected_hex = parts
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations).hex()
    return hmac.compare_digest(digest, expected_hex)
