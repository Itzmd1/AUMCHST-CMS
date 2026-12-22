import json
from html import escape
from uuid import uuid4
from datetime import datetime
from pathlib import Path

from fastapi import (
    APIRouter, Depends, HTTPException,
    Form, File, UploadFile
)
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session
from sqlalchemy import update

from backend.models.student import StudentDB
from backend.models.admission import AdmissionDB
from backend.models.course import CourseDB
from backend.models.department import DepartmentDB
from backend.models.programme import ProgrammeDB
from backend.models.level import LevelDB
from backend.registration_numbers import generate_registration_number
from backend.models.admission_card import AdmissionCardDB
from backend.models.system_setting import SystemSettingDB
from backend.database import get_db
from backend.auth import require_admin
from backend.security import hash_password, verify_password
from backend.services.notification_service import create_notification


router = APIRouter(
    prefix="/admissions",
    tags=["Admission Management"]
)

UPLOAD_DIR = (
    Path(__file__).resolve().parent.parent
    / "uploads" / "student_photos"
)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_PHOTO_SIZE = 3 * 1024 * 1024

ALLOWED_PHOTOS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp"
}

ALLOWED_EXAMS = {"WAEC", "NECO", "NABTEB"}

CREDIT_GRADES = {
    "A1", "B2", "B3", "C4", "C5", "C6"
}

CORE_SUBJECTS = {
    "english language": [
        "english language", "english"
    ],
    "mathematics": [
        "mathematics", "maths", "math"
    ],
    "biology": ["biology"],
    "chemistry": ["chemistry"],
    "physics": ["physics"]
}


class AdmissionApplication(BaseModel):
    full_name: str
    date_of_birth: str
    gender: str
    email: EmailStr
    phone: str
    address: str
    course: str


class AdmissionStatus(BaseModel):
    status: str


class EnrollmentRequest(BaseModel):
    department_id: int
    programme_id: int
    level_id: int
    academic_year: int


def application_response(record):
    return {
        "id": record.id,
        "application_number": record.application_number,
        "admission_number": record.admission_number,
        "registration_number": record.admission_number,
        "full_name": record.full_name,
        "date_of_birth": record.date_of_birth,
        "gender": record.gender,
        "nationality": record.nationality,
        "state_of_origin": record.state_of_origin,
        "email": record.email,
        "phone": record.phone,
        "address": record.address,
        "course": record.course,
        "exam_type": record.exam_type,
        "exam_number": record.exam_number,
        "exam_year": record.exam_year,
        "ssce_results": record.ssce_results,
        "credit_count": record.credit_count,
        "jss_school": record.jss_school,
        "jss_completion_year": record.jss_completion_year,
        "jss_results": record.jss_results,
        "bho_completed": record.bho_completed,
        "requested_entry_level": record.requested_entry_level,
        "photo_url": record.photo_url,
        "status": record.status,
        "created_at": record.created_at
    }


def validate_academic_qualification(
    course_name,
    exam_type,
    exam_number,
    exam_year,
    ssce_results,
    jss_school,
    jss_completion_year,
    jss_results,
    bho_completed,
    requested_entry_level
):
    course = course_name.strip().lower()

    # REMEDIAL STUDIES: JSS / BASIC 9
    if course == "remedial studies":
        if not jss_school or not jss_school.strip():
            raise HTTPException(status_code=400, detail="JSS school name is required.")
        if not jss_completion_year:
            raise HTTPException(status_code=400, detail="JSS completion year is required.")
        try:
            results = json.loads(jss_results or "{}")
        except (TypeError, json.JSONDecodeError):
            raise HTTPException(status_code=400, detail="Invalid JSS results.")

        if not isinstance(results, dict) or not results:
            raise HTTPException(status_code=400, detail="Enter JSS subjects and grades.")

        if len(results) > 20:
            raise HTTPException(status_code=400, detail="Maximum 20 JSS subjects allowed.")

        cleaned = {}
        for subject, grade in results.items():
            subject = str(subject).strip()
            grade = str(grade).strip().upper()
            if not subject or grade not in {"A", "B", "C", "D", "E", "F"}:
                raise HTTPException(status_code=400, detail="Check every JSS subject and grade.")
            key = subject.lower()
            if key in {item.lower() for item in cleaned}:
                raise HTTPException(status_code=400, detail="Duplicate JSS subjects are not allowed.")
            cleaned[subject] = grade

        return None, None, json.dumps(cleaned)

    # BHO: 2 TO 4 CREDITS
    if course == "basic health orientation":
        if not exam_type or exam_type.upper() not in ALLOWED_EXAMS:
            raise HTTPException(
                400,
                "BHO applicants must select WAEC, NECO or NABTEB."
            )

        if not exam_number or not exam_year:
            raise HTTPException(
                400,
                "Please provide your examination number and year."
            )

        try:
            results = json.loads(ssce_results or "{}")
        except (ValueError, TypeError):
            raise HTTPException(
                400,
                "Invalid examination results format."
            )

        if not isinstance(results, dict):
            raise HTTPException(
                400,
                "Examination results must contain subjects and grades."
            )

        credits = sum(
            1 for grade in results.values()
            if str(grade).upper().strip() in CREDIT_GRADES
        )

        if credits < 2 or credits > 4:
            raise HTTPException(
                400,
                "BHO admission requires 2, 3 or 4 credit passes."
            )

        return credits, json.dumps(results), None

    # DIPLOMA PROGRAMMES
    if course in {"public health", "community health"}:

        # BHO GRADUATE APPLYING FOR ND 2
        if (
            str(bho_completed).strip().lower() == "yes"
            and str(requested_entry_level).strip().upper() == "ND 2"
        ):
            return None, ssce_results, None

        if str(requested_entry_level).strip().upper() == "ND 2":
            raise HTTPException(
                400,
                "ND 2 entry requires successful completion of BHO."
            )

        if not exam_type or exam_type.upper() not in ALLOWED_EXAMS:
            raise HTTPException(
                400,
                "Diploma applicants must select WAEC, NECO or NABTEB."
            )

        if not exam_number or not exam_year:
            raise HTTPException(
                400,
                "Please provide your examination number and year."
            )

        try:
            results = json.loads(ssce_results or "{}")
        except (ValueError, TypeError):
            raise HTTPException(
                400,
                "Invalid examination results format."
            )

        if not isinstance(results, dict):
            raise HTTPException(
                400,
                "Examination results must contain subjects and grades."
            )

        normalized_results = {
            str(subject).strip().lower(): str(grade).strip().upper()
            for subject, grade in results.items()
        }

        missing_subjects = []

        for required_subject, aliases in CORE_SUBJECTS.items():
            matched = any(
                normalized_results.get(alias) in CREDIT_GRADES
                for alias in aliases
            )

            if not matched:
                missing_subjects.append(required_subject.title())

        if missing_subjects:
            raise HTTPException(
                400,
                "Diploma requires credit passes in: "
                + ", ".join(missing_subjects)
            )

        credits = sum(
            1 for grade in normalized_results.values()
            if grade in CREDIT_GRADES
        )

        if credits < 5:
            raise HTTPException(
                400,
                "Diploma admission requires at least 5 credits."
            )

        return credits, json.dumps(results), None

    raise HTTPException(
        400,
        "Admission requirements for this course have not been configured."
    )


# PUBLIC ONLINE ADMISSION
@router.get("/status")
def public_admission_status(db: Session = Depends(get_db)):
    setting = db.query(SystemSettingDB).filter_by(
        setting_key="admission_status"
    ).first()

    status = (
        setting.setting_value.strip().lower()
        if setting and setting.setting_value
        else "open"
    )

    return {
        "status": status,
        "message": (
            "Online admission is currently open."
            if status == "open"
            else "Online admission is currently closed."
        )
    }


@router.post("/online-apply")
async def online_apply(
    full_name: str = Form(...),
    date_of_birth: str = Form(...),
    gender: str = Form(...),
    nationality: str = Form(...),
    state_of_origin: str = Form(...),
    email: EmailStr = Form(...),
    phone: str = Form(...),
    address: str = Form(...),
    course_id: int = Form(...),
    password: str = Form(...),
    confirm_password: str = Form(...),
    card_serial_number: str = Form(...),
    card_pin: str = Form(...),
    photo: UploadFile = File(...),

    exam_type: str = Form(None),
    exam_number: str = Form(None),
    exam_year: str = Form(None),
    ssce_results: str = Form(None),

    jss_school: str = Form(None),
    jss_completion_year: str = Form(None),
    jss_results: str = Form(None),

    bho_completed: str = Form(None),
    requested_entry_level: str = Form(None),

    db: Session = Depends(get_db)
):
    admission_setting = db.query(SystemSettingDB).filter_by(
        setting_key="admission_status"
    ).first()

    admission_status = (
        admission_setting.setting_value.strip().lower()
        if admission_setting
        else "open"
    )

    if admission_status != "open":
        raise HTTPException(
            status_code=403,
            detail="Online admission is currently closed. Please check back later."
        )

    if len(password) < 8:
        raise HTTPException(
            400,
            "Password must contain at least 8 characters."
        )

    if password != confirm_password:
        raise HTTPException(
            400,
            "Passwords do not match."
        )

    card = db.query(AdmissionCardDB).filter_by(
        serial_number=card_serial_number.strip().upper()
    ).first()

    if not card or not verify_password(card_pin, card.pin_hash):
        raise HTTPException(400, "Invalid admission card details.")

    if card.sale_status != "sold" or card.usage_status != "unused":
        raise HTTPException(400, "Admission card is not available for use.")

    course = db.query(CourseDB).filter(
        CourseDB.id == course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(
            400,
            "Selected course is not available."
        )

    credit_count, saved_results, saved_jss_results = validate_academic_qualification(
        course.course_name,
        exam_type,
        exam_number,
        exam_year,
        ssce_results,
        jss_school,
        jss_completion_year,
        jss_results,
        bho_completed,
        requested_entry_level
    )

    normalized_email = str(email).lower().strip()

    existing_application = db.query(AdmissionDB).filter(
        AdmissionDB.email == normalized_email
    ).first()

    existing_student = db.query(StudentDB).filter(
        StudentDB.email == normalized_email
    ).first()

    if existing_application or existing_student:
        raise HTTPException(
            409,
            "This email has already been registered."
        )

    if photo.content_type not in ALLOWED_PHOTOS:
        raise HTTPException(
            400,
            "Passport must be JPG, PNG or WEBP."
        )

    photo_bytes = await photo.read()

    if not photo_bytes:
        raise HTTPException(
            400,
            "Please select a passport photograph."
        )

    if len(photo_bytes) > MAX_PHOTO_SIZE:
        raise HTTPException(
            400,
            "Passport photograph must not exceed 3MB."
        )

    extension = ALLOWED_PHOTOS[photo.content_type]
    filename = uuid4().hex + extension
    photo_path = UPLOAD_DIR / filename

    try:
        photo_path.write_bytes(photo_bytes)

        application_number = "AUM-" + uuid4().hex[:8].upper()
        record = AdmissionDB(
            application_number=application_number,
            full_name=full_name.strip(),
            date_of_birth=date_of_birth,
            gender=gender,
            nationality=nationality.strip(),
            state_of_origin=state_of_origin.strip(),
            email=normalized_email,
            phone=phone,
            address=address,
            course=course.course_name,

            exam_type=exam_type.upper() if exam_type else None,
            exam_number=exam_number,
            exam_year=exam_year,
            ssce_results=saved_results,
            credit_count=credit_count,

            jss_school=jss_school,
            jss_completion_year=jss_completion_year,
        jss_results=saved_jss_results,

            bho_completed=bho_completed,
            requested_entry_level=requested_entry_level,

            photo_url="/uploads/student_photos/" + filename,
            password_hash=hash_password(password),
            status="Pending"
        )

        db.add(record)

        card_claim = db.execute(
            update(AdmissionCardDB)
            .where(
                AdmissionCardDB.id == card.id,
                AdmissionCardDB.sale_status == "sold",
                AdmissionCardDB.usage_status == "unused",
            )
            .values(
                usage_status="used",
                application_number=application_number,
                used_at=datetime.utcnow(),
            )
        )

        if card_claim.rowcount != 1:
            raise HTTPException(
                409,
                "This admission card has already been used."
            )

        db.commit()
        db.refresh(record)

    except Exception:
        db.rollback()

        if photo_path.exists():
            photo_path.unlink()

        raise

    return {
        "message": "Admission application submitted successfully.",
        "application": application_response(record)
    }


# PUBLIC APPLICATION LOOKUP
@router.get("/public/{application_number}")
def public_application_lookup(
    application_number: str,
    db: Session = Depends(get_db)
):
    application = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not application:
        raise HTTPException(404, "Application not found.")

    return application_response(application)


# PUBLIC ADMISSION LETTER DETAILS
@router.get("/public/{application_number}/letter")
def public_admission_letter(
    application_number: str,
    db: Session = Depends(get_db)
):
    application = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not application:
        raise HTTPException(404, "Application not found.")

    if application.status not in ["Approved", "Enrolled"]:
        raise HTTPException(
            403,
            "Admission letter is available only after approval."
        )

    return {
        "college_name": "AUM College of Health Science and Technology",
        "motto": "Knowledge is the Key of Life.",
        "tagline": "Better Health, Brighter Future",
        "address": "Naibawa Quartz, near Yanlomo Police Outpost, Naibawa, Zaria Road, Kano State.",
        "email": "Abubakaruba129@gmail.com",
        "letter_title": "PROVISIONAL ADMISSION LETTER",
        "admission_number": application.admission_number,
        "registration_number": application.admission_number,
        "application_number": application.application_number,
        "full_name": application.full_name,
        "course": application.course,
        "date_of_birth": application.date_of_birth,
        "gender": application.gender,
        "nationality": application.nationality,
        "state_of_origin": application.state_of_origin,
        "date_issued": datetime.now().strftime("%d %B %Y"),
        "photo_url": application.photo_url,
        "status": application.status,
        "message": (
            "We are pleased to inform you that you have been "
            "offered provisional admission into the college."
        )
    }


# LEGACY JSON ADMISSION ENDPOINT
@router.post("/apply")
def apply_for_admission(
    application: AdmissionApplication,
    db: Session = Depends(get_db)
):
    raise HTTPException(
        status_code=410,
        detail="This admission route is no longer available. Please use the verified admission scratch card application process."
    )


# ADMIN: VIEW ALL APPLICATIONS
@router.get("/")
def get_applications(
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    applications = db.query(AdmissionDB).all()

    return [
        application_response(application)
        for application in applications
    ]


# ADMIN: VIEW APPLICATION
@router.get("/{application_number}")
def get_application(
    application_number: str,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    application = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not application:
        raise HTTPException(404, "Application not found.")

    return application_response(application)


# ADMIN: APPROVE OR REJECT
@router.put("/{application_number}/status")
async def update_admission_status(
    application_number: str,
    data: AdmissionStatus,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    allowed_status = ["Pending", "Approved", "Rejected"]

    if data.status not in allowed_status:
        raise HTTPException(400, "Invalid admission status.")

    application = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not application:
        raise HTTPException(404, "Application not found.")

    enrolled_student = db.query(StudentDB).filter(
        StudentDB.email == application.email
    ).first()

    if enrolled_student:
        raise HTTPException(
            409,
            "Admission status cannot be changed after student enrollment."
        )

    previous_status = application.status
    application.status = data.status

    db.commit()
    db.refresh(application)

    if (
        data.status in ["Approved", "Rejected"]
        and data.status != previous_status
    ):
        safe_name = escape(application.full_name)
        safe_application = escape(application.application_number)

        if data.status == "Approved":
            subject = "AUMCHST Admission Approval"
            message = (
                f"Dear {safe_name},"
                "<p>Congratulations! Your admission application "
                "has been approved.</p>"
                f"<p>Application number: {safe_application}</p>"
                "<p>Your official student registration number will be "
                "assigned when you complete enrollment at the college.</p>"
                "<p>Please contact the college for further instructions.</p>"
            )
        else:
            subject = "AUMCHST Admission Application Update"
            message = (
                f"Dear {safe_name},"
                "<p>Thank you for applying to AUM College of Health "
                "Science and Technology.</p>"
                "<p>We regret to inform you that your application "
                "has not been approved.</p>"
                f"<p>Application number: {safe_application}</p>"
                "<p>For further information, please contact the college.</p>"
            )

        html_content = (
            '<div style="font-family:Arial,sans-serif;line-height:1.6;">'
            f"{message}"
            "<p>AUM College of Health Science and Technology</p>"
            "<p>Knowledge is the Key of Life.</p>"
            "</div>"
        )

        await create_notification(
            db=db,
            recipient_email=application.email,
            recipient_name=application.full_name,
            subject=subject,
            content=html_content,
            notification_type="admission_status",
            related_type="admission",
            related_id=application.application_number
        )

    return {
        "message": "Admission status updated successfully.",
        "application": application_response(application)
    }


# ADMIN: ENROLL APPROVED APPLICANT
@router.post("/{application_number}/enroll")
def enroll_approved_applicant(
    application_number: str,
    data: EnrollmentRequest,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    application = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not application:
        raise HTTPException(404, "Admission application not found.")

    if application.status != "Approved":
        raise HTTPException(
            400,
            "Only approved applicants can be enrolled."
        )

    existing_student = db.query(StudentDB).filter(
        StudentDB.email == application.email
    ).first()

    if existing_student:
        raise HTTPException(
            409,
            "Applicant is already registered as a student."
        )

    if data.academic_year < 2000 or data.academic_year > 2100:
        raise HTTPException(400, "Invalid academic year.")

    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == data.department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(400, "Selected department is not active.")

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == data.programme_id,
        ProgrammeDB.department_id == department.id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(
            400,
            "Selected programme is not active or does not belong to the selected department."
        )

    level = db.query(LevelDB).filter(
        LevelDB.id == data.level_id,
        LevelDB.programme_id == programme.id,
        LevelDB.is_active == 1
    ).first()

    if not level:
        raise HTTPException(
            400,
            "Selected level is not active or does not belong to the selected programme."
        )

    try:
        registration_number = generate_registration_number(
            db,
            programme.id,
            data.academic_year
        )

        student = StudentDB(
            full_name=application.full_name,
            email=application.email,
            phone=application.phone,
            gender=application.gender,
            course=programme.programme_name,
            programme_id=programme.id,
            level_id=level.id,
            photo_url=application.photo_url,
            password_hash=application.password_hash,
            is_active=True
        )

        db.add(student)
        db.flush()

        student.registration_number = registration_number
        application.admission_number = registration_number
        application.status = "Enrolled"

        db.commit()
        db.refresh(student)
        db.refresh(application)

    except ValueError as exc:
        db.rollback()
        raise HTTPException(400, str(exc))

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Enrollment could not be completed. No changes were saved."
        )

    return {
        "message": "Approved applicant enrolled successfully.",
        "student": {
            "student_id": student.id,
            "registration_number": student.registration_number,
            "full_name": student.full_name,
            "email": student.email,
            "course": student.course,
            "programme": programme.programme_name,
            "level": level.level_name,
            "photo_url": student.photo_url
        },
        "admission_number": application.admission_number,
        "application_status": application.status
    }
