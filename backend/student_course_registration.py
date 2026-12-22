from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import get_db
from backend.models.course import CourseDB
from backend.models.course_registration import CourseRegistrationDB
from backend.models.student import StudentDB
from backend.student_portal import get_current_student


router = APIRouter(
    prefix="/student-course-registration",
    tags=["Student Course Registration"]
)


class CourseRegistrationCreate(BaseModel):
    course_id: int
    academic_session: str
    semester: str


@router.get("/available-courses")
def available_courses(
    db: Session = Depends(get_db),
    student: StudentDB = Depends(get_current_student)
):
    courses = db.query(CourseDB).filter(
        CourseDB.is_active == 1
    ).all()

    return [
        {
            "id": c.id,
            "course_code": c.course_code,
            "course_name": c.course_name,
            "duration": c.duration,
            "description": c.description
        }
        for c in courses
    ]


@router.post("/register")
def register_course(
    data: CourseRegistrationCreate,
    db: Session = Depends(get_db),
    student: StudentDB = Depends(get_current_student)
):
    session_name = data.academic_session.strip()
    semester_name = data.semester.strip()

    if not session_name or not semester_name:
        raise HTTPException(
            status_code=400,
            detail="Academic session and semester are required"
        )

    course = db.query(CourseDB).filter(
        CourseDB.id == data.course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found or inactive"
        )

    registration = CourseRegistrationDB(
        student_id=student.id,
        course_id=course.id,
        academic_session=session_name,
        semester=semester_name
    )

    db.add(registration)

    try:
        db.commit()
        db.refresh(registration)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Course already registered for this semester"
        )

    return {
        "message": "Course registration successful",
        "registration_id": registration.id,
        "course_code": course.course_code,
        "course_name": course.course_name,
        "academic_session": session_name,
        "semester": semester_name,
        "status": registration.status
    }


@router.get("/my-courses")
def my_registered_courses(
    academic_session: str = None,
    db: Session = Depends(get_db),
    student: StudentDB = Depends(get_current_student)
):
    query = db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.student_id == student.id
    )

    if academic_session:
        query = query.filter(
            CourseRegistrationDB.academic_session == academic_session
        )

    registrations = query.order_by(
        CourseRegistrationDB.id.desc()
    ).all()

    result = []

    for item in registrations:
        course = db.query(CourseDB).filter(
            CourseDB.id == item.course_id
        ).first()

        if course:
            result.append({
                "registration_id": item.id,
                "course_code": course.course_code,
                "course_name": course.course_name,
                "academic_session": item.academic_session,
                "semester": item.semester,
                "status": item.status,
                "registered_at": item.registered_at
            })

    return result
# ==========================================
# ADMIN COURSE REGISTRATION MANAGEMENT
# ==========================================

from backend.auth import require_admin


class CourseRegistrationStatusUpdate(BaseModel):
    status: str


@router.get("/admin/registrations")
def admin_all_course_registrations(
    academic_session: str = None,
    semester: str = None,
    status: str = None,
    course_id: int = None,
    search: str = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = (
        db.query(
            CourseRegistrationDB,
            StudentDB,
            CourseDB
        )
        .join(
            StudentDB,
            StudentDB.id == CourseRegistrationDB.student_id
        )
        .join(
            CourseDB,
            CourseDB.id == CourseRegistrationDB.course_id
        )
    )

    if academic_session:
        query = query.filter(
            CourseRegistrationDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            CourseRegistrationDB.semester == semester
        )

    if status:
        query = query.filter(
            CourseRegistrationDB.status == status.lower()
        )

    if course_id:
        query = query.filter(
            CourseRegistrationDB.course_id == course_id
        )

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (StudentDB.full_name.ilike(term)) |
            (StudentDB.registration_number.ilike(term)) |
            (CourseDB.course_code.ilike(term)) |
            (CourseDB.course_name.ilike(term))
        )

    records = query.order_by(
        CourseRegistrationDB.id.desc()
    ).all()

    return [
        {
            "registration_id": registration.id,
            "student_id": student.id,
            "student_name": student.full_name,
            "registration_number": student.registration_number,
            "course_id": course.id,
            "course_code": course.course_code,
            "course_name": course.course_name,
            "academic_session": registration.academic_session,
            "semester": registration.semester,
            "status": registration.status,
            "registered_at": registration.registered_at
        }
        for registration, student, course in records
    ]


# ==========================================
# ADMIN REGISTRATION SUMMARY
# ==========================================

@router.get("/admin/summary")
def admin_course_registration_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total = db.query(CourseRegistrationDB).count()

    registered = db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.status == "registered"
    ).count()

    dropped = db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.status == "dropped"
    ).count()

    cancelled = db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.status == "cancelled"
    ).count()

    return {
        "total": total,
        "registered": registered,
        "dropped": dropped,
        "cancelled": cancelled
    }


# ==========================================
# ADMIN UPDATE REGISTRATION STATUS
# ==========================================

@router.patch("/admin/registrations/{registration_id}/status")
def admin_update_registration_status(
    registration_id: int,
    data: CourseRegistrationStatusUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    allowed_statuses = [
        "registered",
        "dropped",
        "cancelled"
    ]

    new_status = data.status.strip().lower()

    if new_status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Invalid registration status."
        )

    registration = db.query(
        CourseRegistrationDB
    ).filter(
        CourseRegistrationDB.id == registration_id
    ).first()

    if not registration:
        raise HTTPException(
            status_code=404,
            detail="Course registration not found."
        )

    registration.status = new_status

    db.commit()
    db.refresh(registration)

    return {
        "message": "Course registration status updated successfully.",
        "registration_id": registration.id,
        "status": registration.status
    }
