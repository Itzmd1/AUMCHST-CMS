from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.lecturer import LecturerDB
from backend.models.department import DepartmentDB
from backend.security import hash_password
from backend.auth import require_admin

router = APIRouter(
    prefix="/lecturers",
    tags=["Lecturer Management"]
)


class LecturerCreate(BaseModel):
    full_name: str = Field(min_length=3, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    qualification: str = Field(min_length=2, max_length=150)
    department_id: int
    specialization: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=8, max_length=128)


def serialize_lecturer(lecturer):
    return {
        "id": lecturer.id,
        "lecturer_id": lecturer.lecturer_id,
        "full_name": lecturer.full_name,
        "email": lecturer.email,
        "phone": lecturer.phone,
        "qualification": lecturer.qualification,
        "department_id": lecturer.department_id,
        "specialization": lecturer.specialization,
        "is_active": bool(lecturer.is_active)
    }


@router.post("/register")
def register_lecturer(
    data: LecturerCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == data.department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(404, "Active department not found")

    email = str(data.email).strip().lower()

    existing = db.query(LecturerDB).filter(
        LecturerDB.email == email
    ).first()

    if existing:
        raise HTTPException(409, "Lecturer email already exists")

    lecturer = LecturerDB(
        lecturer_id="AUM-LEC-" + uuid4().hex[:8].upper(),
        full_name=data.full_name.strip(),
        email=email,
        phone=data.phone.strip(),
        qualification=data.qualification.strip(),
        department_id=data.department_id,
        specialization=data.specialization.strip(),
        password_hash=hash_password(data.password),
        is_active=1
    )

    try:
        db.add(lecturer)
        db.commit()
        db.refresh(lecturer)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not register lecturer")

    return {
        "message": "Lecturer registered successfully",
        "lecturer": serialize_lecturer(lecturer)
    }


@router.get("/")
def get_lecturers(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    lecturers = db.query(LecturerDB).order_by(
        LecturerDB.full_name
    ).all()

    return [
        serialize_lecturer(item)
        for item in lecturers
    ]


@router.get("/{lecturer_id}")
def get_lecturer(
    lecturer_id: str,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    lecturer = db.query(LecturerDB).filter(
        LecturerDB.lecturer_id == lecturer_id
    ).first()

    if not lecturer:
        raise HTTPException(404, "Lecturer not found")

    return serialize_lecturer(lecturer)


@router.patch("/{lecturer_id}/status")
def update_lecturer_status(
    lecturer_id: str,
    is_active: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    lecturer = db.query(LecturerDB).filter(
        LecturerDB.lecturer_id == lecturer_id
    ).first()

    if not lecturer:
        raise HTTPException(404, "Lecturer not found")

    if is_active:
        department = db.query(DepartmentDB).filter(
            DepartmentDB.id == lecturer.department_id,
            DepartmentDB.is_active == 1
        ).first()

        if not department:
            raise HTTPException(
                400,
                "Cannot activate lecturer while department is inactive"
            )

    lecturer.is_active = 1 if is_active else 0

    try:
        db.commit()
        db.refresh(lecturer)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not update lecturer status")

    return {
        "message": "Lecturer status updated successfully",
        "lecturer": serialize_lecturer(lecturer)
    }
class LecturerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=3, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    qualification: str | None = Field(default=None, min_length=2, max_length=150)
    department_id: int | None = None
    specialization: str | None = Field(default=None, min_length=2, max_length=150)
@router.put("/{lecturer_id}")
def update_lecturer(
    lecturer_id: str,
    data: LecturerUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    lecturer = db.query(LecturerDB).filter(
        LecturerDB.lecturer_id == lecturer_id
    ).first()

    if not lecturer:
        raise HTTPException(404, "Lecturer not found")

    updates = data.dict(exclude_unset=True)

    if not updates:
        raise HTTPException(400, "No changes provided")

    if "email" in updates and updates["email"] is not None:
        email = str(updates["email"]).strip().lower()

        duplicate = db.query(LecturerDB).filter(
            LecturerDB.email == email,
            LecturerDB.id != lecturer.id
        ).first()

        if duplicate:
            raise HTTPException(409, "Email already exists")

        updates["email"] = email

    if "department_id" in updates:
        department = db.query(DepartmentDB).filter(
            DepartmentDB.id == updates["department_id"],
            DepartmentDB.is_active == 1
        ).first()

        if not department:
            raise HTTPException(404, "Active department not found")

    for field, value in updates.items():
        if value is not None and isinstance(value, str):
            value = value.strip()
        setattr(lecturer, field, value)

    try:
        db.commit()
        db.refresh(lecturer)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not update lecturer")

    return {
        "message": "Lecturer updated successfully",
        "lecturer": serialize_lecturer(lecturer)
    }
