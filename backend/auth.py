import os
import jwt

from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.student import StudentDB
from backend.models.lecturer import LecturerDB

security = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(
            status_code=500,
            detail="Security configuration error"
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=["HS256"]
        )

        role = payload.get("role")
        subject = payload.get("sub")

        if not role or not subject:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token"
            )

    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    if role == "admin":
        if subject != "admin":
            raise HTTPException(
                status_code=401,
                detail="Invalid admin token"
            )

        return {
            "role": "admin",
            "id": "admin"
        }

    try:
        user_id = int(subject)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid user token"
        )

    if role == "student":
        user = db.query(StudentDB).filter(
            StudentDB.id == user_id,
            StudentDB.is_active == True
        ).first()

    elif role == "lecturer":
        user = db.query(LecturerDB).filter(
            LecturerDB.id == user_id,
            LecturerDB.is_active == 1
        ).first()

    else:
        raise HTTPException(
            status_code=403,
            detail="Unauthorized account role"
        )

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Account not found or inactive"
        )

    return {
        "role": role,
        "id": user_id,
        "user": user
    }


def require_admin(
    current=Depends(get_current_user)
):
    if current["role"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return current


def require_lecturer(
    current=Depends(get_current_user)
):
    if current["role"] != "lecturer":
        raise HTTPException(
            status_code=403,
            detail="Lecturer access required"
        )

    return current


def require_student(
    current=Depends(get_current_user)
):
    if current["role"] != "student":
        raise HTTPException(
            status_code=403,
            detail="Student access required"
        )

    return current


def require_admin_or_lecturer(
    current=Depends(get_current_user)
):
    if current["role"] not in ["admin", "lecturer"]:
        raise HTTPException(
            status_code=403,
            detail="Admin or Lecturer access required"
        )

    return current
