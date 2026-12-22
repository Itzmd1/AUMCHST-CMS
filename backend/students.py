from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.student import StudentDB
from backend.models.programme import ProgrammeDB
from backend.models.level import LevelDB
from backend.auth import require_admin
from backend.registration_numbers import generate_registration_number


router = APIRouter(
    prefix="/students",
    tags=["Students"]
)


class StudentCreate(BaseModel):
    full_name: str
    email: EmailStr
    phone: str
    programme_id: int
    level_id: int
    admission_year: int = Field(ge=2000, le=2100)


def student_response(student):
    return {
        "id": student.id,
        "registration_number": student.registration_number,
        "full_name": student.full_name,
        "email": student.email,
        "phone": student.phone,
        "course": student.course,
        "programme_id": student.programme_id,
        "programme_name": (
            student.programme.programme_name
            if student.programme else None
        ),
        "level_id": student.level_id,
        "level_name": (
            student.level.level_name
            if student.level else None
        ),
        "department_id": (
            student.programme.department_id
            if student.programme else None
        ),
        "department_name": (
            student.programme.department.name
            if student.programme and student.programme.department
            else None
        ),
        "is_active": student.is_active
    }


@router.post("/register")
def register_student(
    student: StudentCreate,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    existing = db.query(StudentDB).filter(
        StudentDB.email == student.email
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == student.programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(
            status_code=400,
            detail="Active programme not found"
        )

    level = db.query(LevelDB).filter(
        LevelDB.id == student.level_id,
        LevelDB.programme_id == programme.id,
        LevelDB.is_active == 1
    ).first()

    if not level:
        raise HTTPException(
            status_code=400,
            detail="Selected level does not belong to the selected programme"
        )

    new_student = StudentDB(
        full_name=student.full_name.strip(),
        email=str(student.email).lower(),
        phone=student.phone.strip(),
        course=programme.programme_name,
        programme_id=programme.id,
        level_id=level.id
    )

    try:
        db.add(new_student)
        db.flush()

        new_student.registration_number = generate_registration_number(
            db=db,
            programme_id=programme.id,
            academic_year=student.admission_year
        )

        db.commit()
        db.refresh(new_student)

        return {
            "message": "Student registered successfully",
            "student": student_response(new_student)
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Registration number or student details already exist"
        )

    except ValueError as exc:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Student registration failed"
        )


@router.get("/")
def get_students(
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    students = db.query(StudentDB).all()

    return [student_response(student) for student in students]
