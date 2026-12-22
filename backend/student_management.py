from pathlib import Path
from uuid import uuid4
from datetime import datetime, date

from fastapi import (
    APIRouter,
    HTTPException,
    Depends,
    Form,
    File,
    UploadFile
)
from pydantic import EmailStr
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.student import StudentDB
from backend.models.department import DepartmentDB
from backend.models.programme import ProgrammeDB
from backend.models.level import LevelDB
from backend.models.admission import AdmissionDB
from backend.models.student_registration_history import (
    StudentRegistrationHistoryDB
)
from backend.auth import require_admin, require_admin_or_lecturer
from backend.security import hash_password
from backend.registration_numbers import generate_registration_number


router = APIRouter(
    prefix="/student-management",
    tags=["Student Management"]
)

UPLOAD_DIR = (
    Path(__file__).resolve().parent.parent
    / "uploads"
    / "student_photos"
)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_PHOTO_SIZE = 3 * 1024 * 1024

PHOTO_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}


def student_response(student):
    programme = student.programme
    department = programme.department if programme else None
    level = student.level

    registration_year = None

    if student.registration_number:
        parts = student.registration_number.split("/")

        try:
            if len(parts) == 4:
                registration_year = int(parts[2])
            elif len(parts) == 3:
                registration_year = int(parts[1])
        except (ValueError, IndexError):
            pass

    return {
        "id": student.id,
        "registration_number": student.registration_number,
        "registration_year": registration_year,
        "full_name": student.full_name,
        "email": student.email,
        "phone": student.phone,
        "date_of_birth": student.date_of_birth.isoformat() if student.date_of_birth else None,
        "gender": student.gender,
        "nationality": student.nationality,
        "state_of_origin": student.state_of_origin,
        "department_id": department.id if department else None,
        "department_name": department.name if department else None,
        "programme_id": programme.id if programme else None,
        "programme_name": programme.programme_name if programme else None,
        "level_id": level.id if level else None,
        "level_name": level.level_name if level else None,
        "course": student.course,
        "photo_url": student.photo_url,
        "is_active": student.is_active
    }


def validate_academic_selection(
    db,
    department_id,
    programme_id,
    level_id,
    admission_year
):
    if not 2000 <= admission_year <= 2100:
        raise HTTPException(400, "Invalid admission year.")

    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(400, "Please select a valid active department.")

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.is_active == 1,
        ProgrammeDB.department_id == department_id
    ).first()

    if not programme:
        raise HTTPException(
            400,
            "The selected programme does not belong to this department."
        )

    level = None

    if level_id is not None:
        level = db.query(LevelDB).filter(
            LevelDB.id == level_id,
            LevelDB.programme_id == programme_id,
            LevelDB.is_active == 1
        ).first()

        if not level:
            raise HTTPException(
                400,
                "Please select a valid level for the selected programme."
            )

    return department, programme, level


async def save_student_photo(photo):
    if photo is None:
        return None

    if photo.content_type not in PHOTO_TYPES:
        raise HTTPException(
            400,
            "Passport must be JPG, PNG or WEBP."
        )

    photo_bytes = await photo.read(MAX_PHOTO_SIZE + 1)

    if not photo_bytes:
        raise HTTPException(400, "The selected passport photo is empty.")

    if len(photo_bytes) > MAX_PHOTO_SIZE:
        raise HTTPException(
            400,
            "Passport photograph must not exceed 3MB."
        )

    if photo_bytes.startswith(b"\xff\xd8\xff"):
        detected_type = "image/jpeg"
    elif photo_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_type = "image/png"
    elif (
        len(photo_bytes) >= 12
        and photo_bytes[:4] == b"RIFF"
        and photo_bytes[8:12] == b"WEBP"
    ):
        detected_type = "image/webp"
    else:
        raise HTTPException(
            400,
            "The uploaded file is not a valid JPG, PNG or WEBP image."
        )

    if detected_type != photo.content_type:
        raise HTTPException(
            400,
            "The image file type does not match its content."
        )

    filename = uuid4().hex + PHOTO_TYPES[detected_type]
    destination = UPLOAD_DIR / filename
    destination.write_bytes(photo_bytes)

    return "/uploads/student_photos/" + filename


def get_academic_year_from_registration(registration_number):
    if not registration_number:
        return datetime.now().year

    parts = registration_number.split("/")

    try:
        if len(parts) == 4:
            year = int(parts[2])
        elif len(parts) == 3:
            year = int(parts[1])
        else:
            year = datetime.now().year

        if 2000 <= year <= 2100:
            return year

    except (ValueError, IndexError):
        pass

    return datetime.now().year


@router.get("/options/levels")
def level_options(
    programme_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(404, "Active programme not found.")

    levels = db.query(LevelDB).filter(
        LevelDB.programme_id == programme_id,
        LevelDB.is_active == 1
    ).order_by(
        LevelDB.display_order,
        LevelDB.id
    ).all()

    return [
        {
            "id": level.id,
            "level_code": level.level_code,
            "level_name": level.level_name,
            "programme_id": level.programme_id
        }
        for level in levels
    ]


@router.post("/register")
async def register_student(
    full_name: str = Form(...),
    email: EmailStr = Form(...),
    phone: str = Form(...),
    date_of_birth: date = Form(...),
    gender: str = Form(...),
    nationality: str = Form(...),
    state_of_origin: str = Form(...),
    department_id: int = Form(...),
    programme_id: int = Form(...),
    level_id: int = Form(...),
    admission_year: int = Form(...),
    password: str = Form(...),
    photo: UploadFile = File(None),
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    if len(password) < 8:
        raise HTTPException(
            400,
            "Student password must contain at least 8 characters."
        )

    if gender not in ["Male", "Female"]:
        raise HTTPException(400, "Invalid gender.")

    if not nationality.strip() or not state_of_origin.strip():
        raise HTTPException(
            400,
            "Nationality and State of Origin are required."
        )

    normalized_email = str(email).lower().strip()

    existing = db.query(StudentDB).filter(
        StudentDB.email == normalized_email
    ).first()

    if existing:
        raise HTTPException(409, "Email already registered.")

    _, programme, level = validate_academic_selection(
        db,
        department_id,
        programme_id,
        level_id,
        admission_year
    )

    photo_url = None

    try:
        photo_url = await save_student_photo(photo)

        student = StudentDB(
            full_name=full_name.strip(),
            email=normalized_email,
            phone=phone.strip(),
            date_of_birth=date_of_birth,
            gender=gender,
            nationality=nationality.strip(),
            state_of_origin=state_of_origin.strip(),
            course=programme.programme_name,
            programme_id=programme.id,
            level_id=level.id,
            photo_url=photo_url,
            password_hash=hash_password(password)
        )

        db.add(student)
        db.flush()

        student.registration_number = generate_registration_number(
            db,
            programme.id,
            admission_year
        )

        db.commit()
        db.refresh(student)

    except Exception:
        db.rollback()

        if photo_url:
            saved_file = UPLOAD_DIR / Path(photo_url).name
            if saved_file.exists():
                saved_file.unlink()

        raise

    return {
        "message": "Student profile created successfully.",
        "student": student_response(student)
    }


@router.get("/")
def all_students(
    db: Session = Depends(get_db),
    current: dict = Depends(require_admin_or_lecturer)
):
    students = db.query(StudentDB).filter(
        StudentDB.is_active == True
    ).order_by(StudentDB.id.desc()).all()

    if current["role"] == "lecturer":
        return [
            {
                "id": student.id,
                "registration_number": student.registration_number,
                "full_name": student.full_name,
                "course": student.course,
                "programme_id": student.programme_id,
                "level_id": student.level_id
            }
            for student in students
        ]

    return [student_response(student) for student in students]


@router.get("/inactive/list")
def inactive_students(
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    students = db.query(StudentDB).filter(
        StudentDB.is_active == False
    ).order_by(StudentDB.id.desc()).all()

    return [student_response(student) for student in students]


@router.get("/{student_id}")
def get_student(
    student_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(404, "Active student not found.")

    return student_response(student)


@router.put("/{student_id}")
async def update_student(
    student_id: int,
    full_name: str = Form(...),
    email: EmailStr = Form(...),
    phone: str = Form(...),
    date_of_birth: date = Form(...),
    gender: str = Form(...),
    nationality: str = Form(...),
    state_of_origin: str = Form(...),
    department_id: int = Form(...),
    programme_id: int = Form(...),
    level_id: str = Form(""),
    admission_year: int = Form(...),
    password: str = Form(""),
    change_reason: str = Form(""),
    photo: UploadFile = File(None),
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(404, "Active student not found.")

    normalized_email = str(email).lower().strip()

    existing = db.query(StudentDB).filter(
        StudentDB.email == normalized_email,
        StudentDB.id != student_id
    ).first()

    if existing:
        raise HTTPException(409, "Email already registered.")

    if gender not in ["Male", "Female"]:
        raise HTTPException(400, "Invalid gender.")

    if not nationality.strip() or not state_of_origin.strip():
        raise HTTPException(
            400,
            "Nationality and State of Origin are required."
        )

    if password and len(password) < 8:
        raise HTTPException(
            400,
            "New password must contain at least 8 characters."
        )

    selected_level_id = (
        int(level_id.strip()) if level_id.strip() else None
    )

    _, programme, level = validate_academic_selection(
        db,
        department_id,
        programme_id,
        selected_level_id,
        admission_year
    )

    if level is None and (
        student.level_id is not None
        or student.programme_id != programme.id
    ):
        raise HTTPException(
            400,
            "Please select a valid level for this student."
        )

    programme_changed = student.programme_id != programme.id
    new_level_id = level.id if level else None
    level_changed = student.level_id != new_level_id

    if programme_changed and len(change_reason.strip()) < 5:
        raise HTTPException(
            400,
            "Please provide a reason of at least 5 characters for changing the programme."
        )

    old_registration_number = student.registration_number
    old_programme_id = student.programme_id
    old_level_id = student.level_id

    photo_url = None

    try:
        photo_url = await save_student_photo(photo)

        if programme_changed:
            academic_year = get_academic_year_from_registration(
                old_registration_number
            )

            student.registration_number = generate_registration_number(
                db,
                programme.id,
                academic_year
            )

        student.full_name = full_name.strip()
        student.email = normalized_email
        student.phone = phone.strip()
        student.date_of_birth = date_of_birth
        student.gender = gender
        student.nationality = nationality.strip()
        student.state_of_origin = state_of_origin.strip()
        student.course = programme.programme_name
        student.programme_id = programme.id
        student.level_id = new_level_id

        if photo_url:
            student.photo_url = photo_url

        if password:
            student.password_hash = hash_password(password)

        if programme_changed or level_changed:
            history = StudentRegistrationHistoryDB(
                student_id=student.id,
                old_registration_number=old_registration_number,
                new_registration_number=student.registration_number,
                old_programme_id=old_programme_id,
                new_programme_id=student.programme_id,
                old_level_id=old_level_id,
                new_level_id=student.level_id,
                changed_by=str(admin.get("id", "admin")),
                reason=change_reason.strip() or "Student level updated."
            )
            db.add(history)

        if programme_changed:
            enrolled_applications = db.query(AdmissionDB).filter(
                AdmissionDB.email == normalized_email,
                AdmissionDB.status == "Enrolled"
            ).all()

            if len(enrolled_applications) > 1:
                raise HTTPException(
                    409,
                    "Multiple enrolled admission records match this email. Resolve the records before changing the programme."
                )

            if len(enrolled_applications) == 1:
                enrolled_applications[0].admission_number = (
                    student.registration_number
                )

        db.commit()
        db.refresh(student)

    except Exception:
        db.rollback()

        if photo_url:
            saved_file = UPLOAD_DIR / Path(photo_url).name
            if saved_file.exists():
                saved_file.unlink()

        raise

    return {
        "message": "Student information updated successfully.",
        "student": student_response(student)
    }


@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(404, "Student not found.")

    student.is_active = False
    db.commit()

    return {
        "message": "Student deactivated successfully.",
        "student_id": student.id
    }


@router.post("/{student_id}/restore")
def restore_student(
    student_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(404, "Student not found.")

    student.is_active = True
    db.commit()

    return {
        "message": "Student restored successfully.",
        "student_id": student.id
    }
