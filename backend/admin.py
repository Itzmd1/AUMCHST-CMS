import os
import hmac
import jwt

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from backend.auth import require_admin

router = APIRouter(
    prefix="/admin",
    tags=["Admin Management"]
)

# Compatibility: existing modules can continue importing verify_admin.
verify_admin = require_admin


class AdminLogin(BaseModel):
    username: str
    password: str


@router.post("/login")
def admin_login(data: AdminLogin):
    username = os.getenv("AUM_ADMIN_USERNAME")
    password = os.getenv("AUM_ADMIN_PASSWORD")
    secret = os.getenv("AUM_SECRET_KEY")

    if not username or not password or not secret:
        raise HTTPException(
            status_code=500,
            detail="Admin security configuration is incomplete"
        )

    if not (
        hmac.compare_digest(data.username, username)
        and hmac.compare_digest(data.password, password)
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    payload = {
        "sub": "admin",
        "role": "admin",
        "exp": datetime.now(timezone.utc) + timedelta(hours=8)
    }

    token = jwt.encode(
        payload,
        secret,
        algorithm="HS256"
    )

    return {
        "message": "Admin login successful",
        "access_token": token,
        "token_type": "bearer",
        "expires_in": 28800
    }


@router.get("/dashboard")
def admin_dashboard(
    authenticated: dict = Depends(verify_admin)
):
    return {
        "message": "Welcome to AUMCHST Admin Dashboard",
        "authentication": "Verified",
        "role": authenticated["role"],
        "college": "AUM College of Health Science and Technology",
        "motto": "Knowledge is the Key of Life."
    }
