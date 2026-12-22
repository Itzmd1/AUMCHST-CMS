from datetime import date
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import get_current_user, require_admin

from backend.models.student import StudentDB
from backend.models.staff import StaffDB
from backend.models.lecturer import LecturerDB
from backend.models.department import DepartmentDB

from backend.models.id_card import StudentIDCardDB
from backend.models.staff_id_card import StaffIDCardDB
from backend.models.lecturer_id_card import LecturerIDCardDB


router = APIRouter(
    prefix="/id-cards",
    tags=["ID Card Management"]
)


class IDCardCreate(BaseModel):
    student_id: int
    passport_url: str | None = None
    issue_date: date
    expiry_date: date


class StaffIDCardCreate(BaseModel):
    staff_id: int
    passport_url: str | None = None
    issue_date: date
    expiry_date: date


class LecturerIDCardCreate(BaseModel):
    lecturer_id: int
    passport_url: str | None = None
    issue_date: date
    expiry_date: date


class IDCardStatusUpdate(BaseModel):
    status: str = Field(
        pattern="^(active|suspended|expired)$"
    )


def validate_dates(issue_date, expiry_date):
    if expiry_date <= issue_date:
        raise HTTPException(
            status_code=400,
            detail="Expiry date must be after issue date"
        )


def make_card_number(prefix):
    return (
        f"AUM-{prefix}-{date.today().year}-"
        f"{uuid4().hex[:8].upper()}"
    )


def save_card(db, card):
    try:
        db.add(card)
        db.commit()
        db.refresh(card)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not save ID card"
        )
    return card


def serialize_card(card, card_type, include_private=False):
    result = {
        "card_id": card.id,
        "card_type": card_type,
        "card_number": card.card_number,
        "issue_date": card.issue_date,
        "expiry_date": card.expiry_date,
        "status": card.status,
        "created_at": card.created_at
    }

    if include_private:
        result["passport_url"] = card.passport_url

        if card_type == "student":
            result["student_id"] = card.student_id
        elif card_type == "staff":
            result["staff_id"] = card.staff_id
        elif card_type == "lecturer":
            result["lecturer_id"] = card.lecturer_id

    return result


def verification_result(card, card_type, holder_name, identifier,
                        department=None, designation=None,
                        qualification=None, specialization=None):
    current_status = card.status

    if (
        card.expiry_date < date.today()
        and current_status == "active"
    ):
        current_status = "expired"

    return {
        "college": "AUM College of Health Science and Technology",
        "card_type": card_type,
        "holder_name": holder_name,
        "identifier": identifier,
        "department": department,
        "designation": designation,
        "qualification": qualification,
        "specialization": specialization,
        "card_number": card.card_number,
        "issue_date": card.issue_date,
        "expiry_date": card.expiry_date,
        "status": current_status,
        "valid": current_status == "active"
    }


# ============================================================
# STUDENT ID CARDS
# ============================================================

@router.post("/")
def create_id_card(
    data: IDCardCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    if not student.is_active:
        raise HTTPException(
            status_code=400,
            detail="Student account is inactive"
        )

    validate_dates(data.issue_date, data.expiry_date)

    existing = db.query(StudentIDCardDB).filter(
        StudentIDCardDB.student_id == data.student_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Student already has an ID card"
        )

    card = StudentIDCardDB(
        student_id=data.student_id,
        card_number=make_card_number("ID"),
        passport_url=data.passport_url,
        issue_date=data.issue_date,
        expiry_date=data.expiry_date,
        status="active"
    )

    card = save_card(db, card)

    return {
        "message": "Student ID card created successfully",
        **serialize_card(card, "student", True)
    }


@router.get("/student/{student_id}")
def get_student_id_card(
    student_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    if current["role"] == "student":
        if current["id"] != student_id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own ID card"
            )
    elif current["role"] != "admin":
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    card = db.query(StudentIDCardDB).filter(
        StudentIDCardDB.student_id == student_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="ID card not found"
        )

    return serialize_card(card, "student", True)


# ============================================================
# STAFF ID CARDS
# ============================================================

@router.post("/staff/")
def create_staff_id_card(
    data: StaffIDCardCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    staff = db.query(StaffDB).filter(
        StaffDB.id == data.staff_id
    ).first()

    if not staff:
        raise HTTPException(
            status_code=404,
            detail="Staff member not found"
        )

    if staff.status != "active":
        raise HTTPException(
            status_code=400,
            detail="Staff member is not active"
        )

    validate_dates(data.issue_date, data.expiry_date)

    existing = db.query(StaffIDCardDB).filter(
        StaffIDCardDB.staff_id == data.staff_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Staff member already has an ID card"
        )

    card = StaffIDCardDB(
        staff_id=data.staff_id,
        card_number=make_card_number("STF"),
        passport_url=data.passport_url,
        issue_date=data.issue_date,
        expiry_date=data.expiry_date,
        status="active"
    )

    card = save_card(db, card)

    return {
        "message": "Staff ID card created successfully",
        "holder_name": staff.full_name,
        "employee_id": staff.employee_id,
        "department": staff.department,
        "designation": staff.designation,
        **serialize_card(card, "staff", True)
    }


@router.get("/staff/{staff_id}")
def get_staff_id_card(
    staff_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(StaffIDCardDB).filter(
        StaffIDCardDB.staff_id == staff_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Staff ID card not found"
        )

    return serialize_card(card, "staff", True)


@router.patch("/staff/{card_id}/status")
def update_staff_card_status(
    card_id: int,
    data: IDCardStatusUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(StaffIDCardDB).filter(
        StaffIDCardDB.id == card_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Staff ID card not found"
        )

    card.status = data.status
    card = save_card(db, card)

    return {
        "message": "Staff ID card status updated",
        "card_id": card.id,
        "card_number": card.card_number,
        "status": card.status
    }


# ============================================================
# LECTURER ID CARDS
# ============================================================

@router.post("/lecturers/")
def create_lecturer_id_card(
    data: LecturerIDCardCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    lecturer = db.query(LecturerDB).filter(
        LecturerDB.id == data.lecturer_id
    ).first()

    if not lecturer:
        raise HTTPException(
            status_code=404,
            detail="Lecturer not found"
        )

    if not lecturer.is_active:
        raise HTTPException(
            status_code=400,
            detail="Lecturer account is inactive"
        )

    validate_dates(data.issue_date, data.expiry_date)

    existing = db.query(LecturerIDCardDB).filter(
        LecturerIDCardDB.lecturer_id == data.lecturer_id
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Lecturer already has an ID card"
        )

    card = LecturerIDCardDB(
        lecturer_id=data.lecturer_id,
        card_number=make_card_number("LEC"),
        passport_url=data.passport_url,
        issue_date=data.issue_date,
        expiry_date=data.expiry_date,
        status="active"
    )

    card = save_card(db, card)

    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == lecturer.department_id
    ).first()

    return {
        "message": "Lecturer ID card created successfully",
        "holder_name": lecturer.full_name,
        "lecturer_id": lecturer.lecturer_id,
        "department": department.name if department else None,
        "qualification": lecturer.qualification,
        "specialization": lecturer.specialization,
        **serialize_card(card, "lecturer", True)
    }


@router.get("/lecturers/{lecturer_id}")
def get_lecturer_id_card(
    lecturer_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(LecturerIDCardDB).filter(
        LecturerIDCardDB.lecturer_id == lecturer_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Lecturer ID card not found"
        )

    return serialize_card(card, "lecturer", True)


@router.patch("/lecturers/{card_id}/status")
def update_lecturer_card_status(
    card_id: int,
    data: IDCardStatusUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(LecturerIDCardDB).filter(
        LecturerIDCardDB.id == card_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Lecturer ID card not found"
        )

    card.status = data.status
    card = save_card(db, card)

    return {
        "message": "Lecturer ID card status updated",
        "card_id": card.id,
        "card_number": card.card_number,
        "status": card.status
    }


# ============================================================
# PUBLIC QR VERIFICATION FOR ALL THREE CARD TYPES
# ============================================================

@router.get("/number/{card_number}")
def verify_id_card(
    card_number: str,
    db: Session = Depends(get_db)
):
    student_card = db.query(StudentIDCardDB).filter(
        StudentIDCardDB.card_number == card_number
    ).first()

    if student_card:
        student = db.query(StudentDB).filter(
            StudentDB.id == student_card.student_id
        ).first()

        return verification_result(
            student_card,
            "Student",
            student.full_name if student else "Unknown",
            getattr(student, "registration_number", None)
            if student else None
        )

    staff_card = db.query(StaffIDCardDB).filter(
        StaffIDCardDB.card_number == card_number
    ).first()

    if staff_card:
        staff = db.query(StaffDB).filter(
            StaffDB.id == staff_card.staff_id
        ).first()

        return verification_result(
            staff_card,
            "Staff",
            staff.full_name if staff else "Unknown",
            staff.employee_id if staff else None,
            staff.department if staff else None,
            staff.designation if staff else None,
            staff.qualification if staff else None
        )

    lecturer_card = db.query(LecturerIDCardDB).filter(
        LecturerIDCardDB.card_number == card_number
    ).first()

    if lecturer_card:
        lecturer = db.query(LecturerDB).filter(
            LecturerDB.id == lecturer_card.lecturer_id
        ).first()

        department = None
        if lecturer:
            department_record = db.query(DepartmentDB).filter(
                DepartmentDB.id == lecturer.department_id
            ).first()
            department = (
                department_record.name if department_record else None
            )

        return verification_result(
            lecturer_card,
            "Lecturer",
            lecturer.full_name if lecturer else "Unknown",
            lecturer.lecturer_id if lecturer else None,
            department,
            qualification=lecturer.qualification if lecturer else None,
            specialization=lecturer.specialization if lecturer else None
        )

    raise HTTPException(
        status_code=404,
        detail="ID card not found"
    )


# ============================================================
# STUDENT ID CARD STATUS
# ============================================================

@router.patch("/{card_id}/status")
def update_id_card_status(
    card_id: int,
    data: IDCardStatusUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(StudentIDCardDB).filter(
        StudentIDCardDB.id == card_id
    ).first()

    if not card:
        raise HTTPException(
            status_code=404,
            detail="Student ID card not found"
        )

    card.status = data.status
    card = save_card(db, card)

    return {
        "message": "Student ID card status updated",
        "card_id": card.id,
        "card_number": card.card_number,
        "status": card.status
    }


@router.post("/staff/{staff_id}/photo")
async def upload_staff_id_photo(
    staff_id: int,
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    card = db.query(StaffIDCardDB).filter(
        StaffIDCardDB.staff_id == staff_id
    ).first()

    if not card:
        raise HTTPException(status_code=404, detail="Staff ID card not found")

    allowed = {
        "image/jpeg": (".jpg", b"\xff\xd8\xff"),
        "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
        "image/webp": (".webp", b"RIFF")
    }

    if photo.content_type not in allowed:
        raise HTTPException(status_code=400, detail="Only JPG, PNG and WEBP are allowed")

    content = await photo.read(5 * 1024 * 1024 + 1)

    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Photo must not exceed 5MB")

    extension, signature = allowed[photo.content_type]

    if not content.startswith(signature):
        raise HTTPException(status_code=400, detail="Invalid image file")

    if photo.content_type == "image/webp" and content[8:12] != b"WEBP":
        raise HTTPException(status_code=400, detail="Invalid WEBP image")

    upload_dir = Path(__file__).resolve().parent.parent / "uploads" / "staff_photos"
    upload_dir.mkdir(parents=True, exist_ok=True)

    filename = f"{uuid4().hex}{extension}"
    (upload_dir / filename).write_bytes(content)

    card.passport_url = f"/uploads/staff_photos/{filename}"

    try:
        db.commit()
        db.refresh(card)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not save staff photo")

    return {
        "message": "Staff photo saved successfully",
        "passport_url": card.passport_url
    }
