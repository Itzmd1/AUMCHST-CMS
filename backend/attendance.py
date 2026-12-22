from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import get_db
from backend.auth import (
    require_admin_or_lecturer,
    get_current_user
)

from backend.models.student import StudentDB
from backend.models.course import CourseDB
from backend.models.attendance import AttendanceDB
from backend.models.course_registration import CourseRegistrationDB
from backend.models.timetable import TimetableDB


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance Management"]
)


# ==========================================
# ATTENDANCE SCHEMA
# ==========================================

VALID_STATUSES = [
    "present",
    "absent",
    "late",
    "excused"
]


class AttendanceCreate(BaseModel):
    student_id: int
    course_id: int
    academic_session: str = Field(min_length=4, max_length=30)
    semester: str = Field(min_length=1, max_length=30)
    attendance_date: date
    status: str
    remarks: str | None = None


# ==========================================
# ACCESS CONTROL
# ==========================================

def check_student_access(student_id, current_user):

    if current_user["role"] == "student":

        if current_user["id"] != student_id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own attendance"
            )


def get_lecturer_courses(
    db,
    lecturer_id,
    academic_session=None,
    semester=None
):

    query = db.query(TimetableDB.course_id).filter(
        TimetableDB.lecturer_id == lecturer_id
    )

    if academic_session:
        query = query.filter(
            TimetableDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            TimetableDB.semester == semester
        )

    return list(set(row[0] for row in query.all()))


def check_lecturer_course_access(
    db,
    current_user,
    course_id,
    academic_session,
    semester
):

    if current_user["role"] == "admin":
        return

    assignment = db.query(TimetableDB).filter(
        TimetableDB.lecturer_id == current_user["id"],
        TimetableDB.course_id == course_id,
        TimetableDB.academic_session == academic_session,
        TimetableDB.semester == semester
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=403,
            detail="You are not assigned to teach this course"
        )


# ==========================================
# RESPONSE FORMAT
# ==========================================

def attendance_response(record):

    return {
        "id": record.id,
        "student_id": record.student_id,
        "course_id": record.course_id,
        "academic_session": record.academic_session,
        "semester": record.semester,
        "attendance_date": record.attendance_date,
        "status": record.status,
        "remarks": record.remarks,
        "created_at": record.created_at
    }


# ==========================================
# MARK STUDENT ATTENDANCE
# ==========================================

@router.post("/")
def mark_attendance(
    data: AttendanceCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):

    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Active student not found"
        )

    course = db.query(CourseDB).filter(
        CourseDB.id == data.course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Active course not found"
        )

    status = data.status.strip().lower()

    if status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid attendance status"
        )

    academic_session = data.academic_session.strip()
    semester = data.semester.strip()

    if not academic_session or not semester:
        raise HTTPException(
            status_code=400,
            detail="Academic session and semester are required"
        )

    # Verify lecturer course assignment

    check_lecturer_course_access(
        db,
        current_user,
        data.course_id,
        academic_session,
        semester
    )

    # Verify student course registration

    registration = db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.student_id == data.student_id,
        CourseRegistrationDB.course_id == data.course_id,
        CourseRegistrationDB.academic_session == academic_session,
        CourseRegistrationDB.semester == semester,
        CourseRegistrationDB.status == "registered"
    ).first()

    if not registration:
        raise HTTPException(
            status_code=400,
            detail="Student is not registered for this course in the selected session and semester"
        )

    # Prevent duplicate attendance

    existing = db.query(AttendanceDB).filter(
        AttendanceDB.student_id == data.student_id,
        AttendanceDB.course_id == data.course_id,
        AttendanceDB.academic_session == academic_session,
        AttendanceDB.semester == semester,
        AttendanceDB.attendance_date == data.attendance_date
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Attendance already recorded for this student"
        )

    attendance = AttendanceDB(
        student_id=data.student_id,
        course_id=data.course_id,
        academic_session=academic_session,
        semester=semester,
        attendance_date=data.attendance_date,
        status=status,
        remarks=data.remarks.strip() if data.remarks else None
    )

    db.add(attendance)

    try:
        db.commit()
        db.refresh(attendance)

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Duplicate attendance record"
        )

    return {
        "message": "Attendance recorded successfully",
        "attendance": attendance_response(attendance)
    }


# ==========================================
# ADMIN / LECTURER ATTENDANCE RECORDS
# ==========================================

@router.get("/")
def all_attendance(
    student_id: int | None = None,
    course_id: int | None = None,
    academic_session: str | None = None,
    semester: str | None = None,
    attendance_date: date | None = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):

    query = db.query(AttendanceDB)

    if student_id:
        query = query.filter(
            AttendanceDB.student_id == student_id
        )

    if course_id:
        query = query.filter(
            AttendanceDB.course_id == course_id
        )

    if academic_session:
        query = query.filter(
            AttendanceDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            AttendanceDB.semester == semester
        )

    if attendance_date:
        query = query.filter(
            AttendanceDB.attendance_date == attendance_date
        )

    if current_user["role"] == "lecturer":

        assigned_courses = get_lecturer_courses(
            db,
            current_user["id"],
            academic_session,
            semester
        )

        if course_id and course_id not in assigned_courses:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this course"
            )

        if not assigned_courses:
            return []

        query = query.filter(
            AttendanceDB.course_id.in_(assigned_courses)
        )

    records = query.order_by(
        AttendanceDB.attendance_date.desc(),
        AttendanceDB.id.desc()
    ).all()

    return [
        attendance_response(record)
        for record in records
    ]


# ==========================================
# STUDENT ATTENDANCE HISTORY
# ==========================================

@router.get("/student/{student_id}")
def student_attendance(
    student_id: int,
    academic_session: str | None = None,
    semester: str | None = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):

    check_student_access(student_id, current_user)

    query = db.query(AttendanceDB).filter(
        AttendanceDB.student_id == student_id
    )

    if academic_session:
        query = query.filter(
            AttendanceDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            AttendanceDB.semester == semester
        )

    if current_user["role"] == "lecturer":

        assigned_courses = get_lecturer_courses(
            db,
            current_user["id"],
            academic_session,
            semester
        )

        if not assigned_courses:
            return []

        query = query.filter(
            AttendanceDB.course_id.in_(assigned_courses)
        )

    records = query.order_by(
        AttendanceDB.attendance_date.desc()
    ).all()

    return [
        attendance_response(record)
        for record in records
    ]


# ==========================================
# ATTENDANCE REPORT
# ==========================================

@router.get("/report/{student_id}")
def attendance_report(
    student_id: int,
    academic_session: str | None = None,
    semester: str | None = None,
    course_id: int | None = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):

    check_student_access(student_id, current_user)

    query = db.query(AttendanceDB).filter(
        AttendanceDB.student_id == student_id
    )

    if academic_session:
        query = query.filter(
            AttendanceDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            AttendanceDB.semester == semester
        )

    if course_id:
        query = query.filter(
            AttendanceDB.course_id == course_id
        )

    if current_user["role"] == "lecturer":

        assigned_courses = get_lecturer_courses(
            db,
            current_user["id"],
            academic_session,
            semester
        )

        if course_id and course_id not in assigned_courses:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this course"
            )

        if not assigned_courses:
            records = []
        else:
            query = query.filter(
                AttendanceDB.course_id.in_(assigned_courses)
            )
            records = query.all()

    else:
        records = query.all()

    total = len(records)

    present = sum(
        1 for r in records if r.status == "present"
    )

    absent = sum(
        1 for r in records if r.status == "absent"
    )

    late = sum(
        1 for r in records if r.status == "late"
    )

    excused = sum(
        1 for r in records if r.status == "excused"
    )

    percentage = (
        round((present / total) * 100, 2)
        if total else 0
    )

    return {
        "student_id": student_id,
        "total_classes": total,
        "present": present,
        "absent": absent,
        "late": late,
        "excused": excused,
        "attendance_percentage": percentage
    }


@router.get("/course-students")
def attendance_course_students(
    course_id: int,
    academic_session: str,
    semester: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):
    session_name = academic_session.strip()
    semester_name = semester.strip()

    if not session_name or not semester_name:
        raise HTTPException(
            status_code=400,
            detail="Academic session and semester are required"
        )

    course = db.query(CourseDB).filter(
        CourseDB.id == course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Active course not found"
        )

    check_lecturer_course_access(
        db,
        current_user,
        course_id,
        session_name,
        semester_name
    )

    registrations = db.query(
        StudentDB,
        CourseRegistrationDB
    ).join(
        CourseRegistrationDB,
        CourseRegistrationDB.student_id == StudentDB.id
    ).filter(
        CourseRegistrationDB.course_id == course_id,
        CourseRegistrationDB.academic_session == session_name,
        CourseRegistrationDB.semester == semester_name,
        CourseRegistrationDB.status == "registered",
        StudentDB.is_active == True
    ).order_by(
        StudentDB.full_name.asc()
    ).all()

    return [
        {
            "student_id": student.id,
            "registration_number": student.registration_number,
            "full_name": student.full_name,
            "email": student.email
        }
        for student, registration in registrations
    ]
