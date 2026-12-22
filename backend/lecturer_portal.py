import os
import jwt

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.lecturer import LecturerDB
from backend.models.department import DepartmentDB
from backend.security import verify_password

router = APIRouter(
    prefix="/lecturer-portal",
    tags=["Lecturer Portal"]
)

security = HTTPBearer()


class LecturerLogin(BaseModel):
    email: EmailStr
    password: str


def create_lecturer_token(lecturer_id: int):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(500, "AUM_SECRET_KEY is not configured")

    payload = {
        "sub": str(lecturer_id),
        "role": "lecturer",
        "exp": datetime.now(timezone.utc) + timedelta(hours=8)
    }

    return jwt.encode(payload, secret, algorithm="HS256")


def get_current_lecturer(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(500, "AUM_SECRET_KEY is not configured")

    try:
        payload = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=["HS256"]
        )

        if payload.get("role") != "lecturer":
            raise HTTPException(403, "Lecturer access required")

        lecturer_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(401, "Invalid or expired token")

    lecturer = db.query(LecturerDB).filter(
        LecturerDB.id == lecturer_id,
        LecturerDB.is_active == 1
    ).first()

    if not lecturer:
        raise HTTPException(401, "Lecturer not found or inactive")

    return lecturer


@router.post("/login")
def lecturer_login(
    data: LecturerLogin,
    db: Session = Depends(get_db)
):
    lecturer = db.query(LecturerDB).filter(
        LecturerDB.email == data.email,
        LecturerDB.is_active == 1
    ).first()

    if not lecturer or not lecturer.password_hash:
        raise HTTPException(401, "Invalid email or password")

    if not verify_password(data.password, lecturer.password_hash):
        raise HTTPException(401, "Invalid email or password")

    return {
        "message": "Lecturer login successful",
        "access_token": create_lecturer_token(lecturer.id),
        "token_type": "bearer",
        "expires_in": 28800
    }


@router.get("/me")
def lecturer_profile(
    lecturer: LecturerDB = Depends(get_current_lecturer),
    db: Session = Depends(get_db)
):
    return {
        "lecturer_id": lecturer.lecturer_id,
        "full_name": lecturer.full_name,
        "email": lecturer.email,
        "phone": lecturer.phone,
        "qualification": lecturer.qualification,
        "department_id": lecturer.department_id,
        "department_name": (
            db.query(DepartmentDB.name)
            .filter(DepartmentDB.id == lecturer.department_id)
            .scalar()
        ),
        "department_code": (
            db.query(DepartmentDB.department_code)
            .filter(DepartmentDB.id == lecturer.department_id)
            .scalar()
        ),
        "specialization": lecturer.specialization
    }
