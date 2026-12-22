import html
import os
import jwt
import hmac
import hashlib
import secrets

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.student import StudentDB
from backend.models.password_reset import StudentPasswordResetDB
from backend.security import verify_password, hash_password
from backend.services.notification_service import create_notification


router = APIRouter(
    prefix="/student-portal",
    tags=["Student Portal"]
)

security = HTTPBearer()


class StudentLogin(BaseModel):
    registration_number: str
    password: str


class ForgotPasswordRequest(BaseModel):
    registration_number: str = Field(min_length=2, max_length=100)


class ResetPasswordRequest(BaseModel):
    registration_number: str = Field(min_length=2, max_length=100)
    otp: str = Field(pattern=r"^[0-9]{6}$")
    new_password: str = Field(min_length=8, max_length=128)


def create_token(student_id: int):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(
            status_code=500,
            detail="AUM_SECRET_KEY is not configured"
        )

    payload = {
        "sub": str(student_id),
        "role": "student",
        "exp": datetime.now(timezone.utc) + timedelta(hours=8)
    }

    return jwt.encode(payload, secret, algorithm="HS256")


def get_current_student(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(
            status_code=500,
            detail="AUM_SECRET_KEY is not configured"
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            secret,
            algorithms=["HS256"]
        )

        if payload.get("role") != "student":
            raise HTTPException(
                status_code=403,
                detail="Student access required"
            )

        student_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    student = db.query(StudentDB).filter(
        StudentDB.id == student_id,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(
            status_code=401,
            detail="Student not found or inactive"
        )

    return student


def generate_otp():
    return f"{secrets.randbelow(1000000):06d}"


def hash_otp(student_id: int, otp: str):
    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(
            status_code=500,
            detail="Password reset security is not configured"
        )

    message = f"{student_id}:{otp}".encode()

    return hmac.new(
        secret.encode(),
        message,
        hashlib.sha256
    ).hexdigest()


# ==========================================
# STUDENT LOGIN
# ==========================================

@router.post("/login")
def student_login(
    data: StudentLogin,
    db: Session = Depends(get_db)
):
    student = db.query(StudentDB).filter(
        StudentDB.registration_number == data.registration_number,
        StudentDB.is_active == True
    ).first()

    if not student or not student.password_hash:
        raise HTTPException(
            status_code=401,
            detail="Invalid registration number or password"
        )

    if not verify_password(data.password, student.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid registration number or password"
        )

    return {
        "message": "Student login successful",
        "access_token": create_token(student.id),
        "token_type": "bearer",
        "expires_in": 28800
    }


# ==========================================
# STUDENT PROFILE
# ==========================================

@router.get("/me")
def student_profile(
    student: StudentDB = Depends(get_current_student)
):
    return {
        "student_id": student.id,
        "registration_number": student.registration_number,
        "full_name": student.full_name,
        "email": student.email,
        "phone": student.phone,
        "gender": student.gender,
        "course": student.course,
        "photo_url": student.photo_url
    }


# ==========================================
# FORGOT PASSWORD
# ==========================================

@router.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    db: Session = Depends(get_db)
):
    generic_response = {
        "message": (
            "If the registration number is valid, "
            "password reset instructions will be sent "
            "to the registered email address."
        )
    }

    secret = os.getenv("AUM_SECRET_KEY")

    if not secret:
        raise HTTPException(
            status_code=500,
            detail="Password reset security is not configured"
        )

    student = db.query(StudentDB).filter(
        StudentDB.registration_number == data.registration_number,
        StudentDB.is_active == True
    ).first()

    if not student:
        return generic_response

    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(minutes=15)

    recent_requests = db.query(StudentPasswordResetDB).filter(
        StudentPasswordResetDB.student_id == student.id,
        StudentPasswordResetDB.created_at >= cutoff
    ).count()

    if recent_requests >= 3:
        return generic_response

    # Invalidate previous unused reset codes.
    previous_requests = db.query(StudentPasswordResetDB).filter(
        StudentPasswordResetDB.student_id == student.id,
        StudentPasswordResetDB.used_at.is_(None)
    ).all()

    for previous in previous_requests:
        previous.used_at = now

    otp = generate_otp()

    reset_record = StudentPasswordResetDB(
        student_id=student.id,
        otp_hash=hash_otp(student.id, otp),
        expires_at=now + timedelta(minutes=10),
        attempts=0
    )

    db.add(reset_record)
    db.commit()

    html_content = f"""
    <div style="font-family:Arial,sans-serif;line-height:1.6;">
        <h2>Password Reset Request</h2>
        <p>Dear {html.escape(student.full_name or "Student")},</p>
        <p>Your AUMCHST password reset verification code is:</p>
        <h1 style="letter-spacing:6px;">{otp}</h1>
        <p>This code expires in 10 minutes.</p>
        <p>Do not share this code with anyone.</p>
        <p>If you did not request a password reset, ignore this email.</p>
        <p>AUM College of Health Science and Technology</p>
        <p>Knowledge is the Key of Life.</p>
    </div>
    """

    try:
        notification = await create_notification(
            db=db,
            recipient_email=student.email,
            recipient_name=student.full_name,
            subject="AUMCHST Student Portal Password Reset",
            content=html_content,
            notification_type="password_reset",
            related_type="student",
            related_id=str(student.id)
        )

        if getattr(notification, "status", "failed") != "sent":
            failed_reset = db.query(StudentPasswordResetDB).filter(
                StudentPasswordResetDB.id == reset_record.id
            ).first()

            if failed_reset:
                failed_reset.used_at = now
                db.commit()

    except Exception:
        db.rollback()

        failed_reset = db.query(StudentPasswordResetDB).filter(
            StudentPasswordResetDB.id == reset_record.id
        ).first()

        if failed_reset:
            failed_reset.used_at = now
            db.commit()

    return generic_response


# ==========================================
# RESET PASSWORD
# ==========================================

@router.post("/reset-password")
def reset_student_password(
    data: ResetPasswordRequest,
    db: Session = Depends(get_db)
):
    student = db.query(StudentDB).filter(
        StudentDB.registration_number == data.registration_number,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code."
        )

    reset_record = db.query(StudentPasswordResetDB).filter(
        StudentPasswordResetDB.student_id == student.id,
        StudentPasswordResetDB.used_at.is_(None)
    ).order_by(
        StudentPasswordResetDB.created_at.desc()
    ).first()

    if not reset_record:
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code."
        )

    now = datetime.now(timezone.utc)

    expires_at = reset_record.expires_at

    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now or reset_record.attempts >= 5:
        reset_record.used_at = now
        db.commit()

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code."
        )

    submitted_hash = hash_otp(
        student.id,
        data.otp
    )

    if not hmac.compare_digest(
        submitted_hash,
        reset_record.otp_hash
    ):
        reset_record.attempts += 1

        if reset_record.attempts >= 5:
            reset_record.used_at = now

        db.commit()

        raise HTTPException(
            status_code=400,
            detail="Invalid or expired verification code."
        )

    student.password_hash = hash_password(data.new_password)
    reset_record.used_at = now

    # Invalidate every other unused reset request.
    other_requests = db.query(StudentPasswordResetDB).filter(
        StudentPasswordResetDB.student_id == student.id,
        StudentPasswordResetDB.id != reset_record.id,
        StudentPasswordResetDB.used_at.is_(None)
    ).all()

    for item in other_requests:
        item.used_at = now

    db.commit()

    return {
        "message": "Student password reset successfully. You can now log in."
    }
