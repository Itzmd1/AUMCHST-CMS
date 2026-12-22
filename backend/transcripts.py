from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import (
    get_current_user,
    require_admin,
    require_lecturer
)
from backend.models.student import StudentDB
from backend.models.result import ResultDB
from backend.models.course import CourseDB
from backend.models.course_registration import CourseRegistrationDB
from backend.models.timetable import TimetableDB


router = APIRouter(
    prefix="/transcripts",
    tags=["Academic Transcripts"]
)


def transcript_access(student_id, current_user):
    role = current_user.get("role")

    if role == "admin":
        return

    if role == "student":
        if current_user.get("id") != student_id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own transcript"
            )
        return

    raise HTTPException(
        status_code=403,
        detail="Access denied. Lecturer must use assigned student records."
    )


def build_transcript(student, results, db):
    records = []

    for result in results:
        course = db.query(CourseDB).filter(
            CourseDB.id == result.course_id
        ).first()

        records.append({
            "course_id": result.course_id,
            "course_name": course.course_name if course else "Unknown Course",
            "course_code": course.course_code if course else "---",
            "academic_session": result.academic_session,
            "semester": result.semester,
            "ca_score": result.ca_score,
            "examination_score": result.examination_score,
            "total_score": result.total_score,
            "grade": result.grade,
            "remark": result.remark
        })

    return {
        "student": {
            "id": student.id,
            "full_name": student.full_name,
            "registration_number": student.registration_number,
            "course": student.course
        },
        "total_courses": len(records),
        "results": records
    }


@router.get("/student/{student_id}")
def get_student_transcript(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    transcript_access(student_id, current_user)

    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(404, "Student not found")

    results = db.query(ResultDB).filter(
        ResultDB.student_id == student_id
    ).order_by(
        ResultDB.academic_session,
        ResultDB.semester
    ).all()

    return build_transcript(student, results, db)


@router.get("/lecturer/students")
def get_lecturer_students(
    academic_session: str = None,
    semester: str = None,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_lecturer)
):
    lecturer_id = current_user["id"]

    query = db.query(
        StudentDB,
        CourseRegistrationDB,
        CourseDB
    ).join(
        CourseRegistrationDB,
        CourseRegistrationDB.student_id == StudentDB.id
    ).join(
        CourseDB,
        CourseDB.id == CourseRegistrationDB.course_id
    ).join(
        TimetableDB,
        (
            (TimetableDB.course_id == CourseRegistrationDB.course_id)
            & (
                TimetableDB.academic_session
                == CourseRegistrationDB.academic_session
            )
            & (
                TimetableDB.semester
                == CourseRegistrationDB.semester
            )
        )
    ).filter(
        TimetableDB.lecturer_id == lecturer_id,
        CourseRegistrationDB.status == "registered",
        StudentDB.is_active == True
    )

    if academic_session:
        query = query.filter(
            CourseRegistrationDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            CourseRegistrationDB.semester == semester
        )

    rows = query.order_by(
        StudentDB.full_name
    ).all()

    students = {}

    for student, registration, course in rows:
        if student.id not in students:
            students[student.id] = {
                "student_id": student.id,
                "full_name": student.full_name,
                "registration_number": student.registration_number,
                "programme": student.course,
                "courses": []
            }

        course_record = {
            "course_id": course.id,
            "course_name": course.course_name,
            "course_code": course.course_code,
            "academic_session": registration.academic_session,
            "semester": registration.semester
        }

        if course_record not in students[student.id]["courses"]:
            students[student.id]["courses"].append(course_record)

    return list(students.values())


@router.get("/")
def get_all_transcripts(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin)
):
    students = db.query(StudentDB).filter(
        StudentDB.is_active == True
    ).all()

    transcripts = []

    for student in students:
        results = db.query(ResultDB).filter(
            ResultDB.student_id == student.id
        ).order_by(
            ResultDB.academic_session,
            ResultDB.semester
        ).all()

        if results:
            transcripts.append(
                build_transcript(student, results, db)
            )

    return transcripts
