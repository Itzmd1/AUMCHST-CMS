import os
import hashlib
import hmac
import base64


def hash_password(password: str) -> str:
    salt = os.urandom(16)

    hashed = hashlib.scrypt(
        password.encode(),
        salt=salt,
        n=16384,
        r=8,
        p=1
    )

    return (
        base64.b64encode(salt).decode()
        + "$"
        + base64.b64encode(hashed).decode()
    )


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_text, hash_text = stored_hash.split("$")

        salt = base64.b64decode(salt_text)
        original_hash = base64.b64decode(hash_text)

        new_hash = hashlib.scrypt(
            password.encode(),
            salt=salt,
            n=16384,
            r=8,
            p=1
        )

        return hmac.compare_digest(original_hash, new_hash)

    except (ValueError, TypeError):
        return False
