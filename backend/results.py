from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.result import ResultDB
from backend.models.student import StudentDB
from backend.models.course import CourseDB
from backend.models.timetable import TimetableDB
from backend.models.course_registration import CourseRegistrationDB
from backend.auth import (
    require_admin_or_lecturer,
    get_current_user
)


router = APIRouter(
    prefix="/results",
    tags=["Examination & Results"]
)


class ResultCreate(BaseModel):
    student_id: int
    course_id: int
    academic_session: str = Field(min_length=4, max_length=30)
    semester: str = Field(min_length=1, max_length=30)
    examination_score: float = Field(ge=0, le=70)
    ca_score: float = Field(ge=0, le=30)


def calculate_grade(total):
    if total >= 70:
        return "A", "Excellent"
    elif total >= 60:
        return "B", "Very Good"
    elif total >= 50:
        return "C", "Good"
    elif total >= 45:
        return "D", "Pass"

    return "F", "Fail"


def check_result_access(student_id, current_user):
    if current_user["role"] == "student":
        if current_user["id"] != student_id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own results"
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


def result_response(result):
    return {
        "id": result.id,
        "student_id": result.student_id,
        "course_id": result.course_id,
        "academic_session": result.academic_session,
        "semester": result.semester,
        "examination_score": result.examination_score,
        "ca_score": result.ca_score,
        "total_score": result.total_score,
        "grade": result.grade,
        "remark": result.remark
    }


@router.post("/")
def create_result(
    data: ResultCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):
    academic_session = data.academic_session.strip()
    semester = data.semester.strip()

    if not academic_session or not semester:
        raise HTTPException(
            status_code=400,
            detail="Academic session and semester are required"
        )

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

    check_lecturer_course_access(
        db,
        current_user,
        data.course_id,
        academic_session,
        semester
    )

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
            detail="Student is not registered for this course"
        )

    existing = db.query(ResultDB).filter(
        ResultDB.student_id == data.student_id,
        ResultDB.course_id == data.course_id,
        ResultDB.academic_session == academic_session,
        ResultDB.semester == semester
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Result already exists for this student and semester"
        )

    total = data.examination_score + data.ca_score
    grade, remark = calculate_grade(total)

    result = ResultDB(
        student_id=data.student_id,
        course_id=data.course_id,
        academic_session=academic_session,
        semester=semester,
        examination_score=data.examination_score,
        ca_score=data.ca_score,
        total_score=total,
        grade=grade,
        remark=remark
    )

    try:
        db.add(result)
        db.commit()
        db.refresh(result)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not save result"
        )

    return {
        "message": "Result saved successfully",
        "result": result_response(result)
    }


@router.get("/student/{student_id}")
def get_student_results(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    check_result_access(student_id, current_user)

    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    query = db.query(ResultDB).filter(
        ResultDB.student_id == student_id
    )

    if current_user["role"] == "lecturer":
        course_ids = get_lecturer_courses(
            db,
            current_user["id"]
        )

        if not course_ids:
            return []

        query = query.filter(
            ResultDB.course_id.in_(course_ids)
        )

    results = query.all()

    return [result_response(r) for r in results]


@router.get("/session/{academic_session}")
def get_session_results(
    academic_session: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):
    query = db.query(ResultDB).filter(
        ResultDB.academic_session == academic_session
    )

    if current_user["role"] == "lecturer":
        course_ids = get_lecturer_courses(
            db,
            current_user["id"],
            academic_session
        )

        if not course_ids:
            return []

        query = query.filter(
            ResultDB.course_id.in_(course_ids)
        )

    results = query.all()

    return [result_response(r) for r in results]


@router.get("/")
def get_all_results(
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_admin_or_lecturer)
):
    query = db.query(ResultDB)

    if current_user["role"] == "lecturer":
        course_ids = get_lecturer_courses(
            db,
            current_user["id"]
        )

        if not course_ids:
            return []

        query = query.filter(
            ResultDB.course_id.in_(course_ids)
        )

    results = query.all()

    return [result_response(r) for r in results]
