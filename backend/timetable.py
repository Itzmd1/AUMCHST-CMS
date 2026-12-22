from datetime import time

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin, require_admin_or_lecturer
from backend.models.timetable import TimetableDB
from backend.models.course import CourseDB
from backend.models.lecturer import LecturerDB
from backend.models.department import DepartmentDB


router = APIRouter(
    prefix="/timetable",
    tags=["Timetable Management"]
)

VALID_DAYS = [
    "Monday", "Tuesday", "Wednesday", "Thursday",
    "Friday", "Saturday", "Sunday"
]


class TimetableCreate(BaseModel):
    course_id: int
    lecturer_id: int
    department_id: int
    academic_session: str = Field(min_length=4, max_length=30)
    semester: str = Field(min_length=1, max_length=30)
    day_of_week: str
    start_time: time
    end_time: time
    classroom: str = Field(min_length=1, max_length=100)


def timetable_response(record, db):
    course = db.query(CourseDB).filter(
        CourseDB.id == record.course_id
    ).first()

    return {
        "id": record.id,
        "course_code": course.course_code if course else None,
        "course_name": course.course_name if course else None,
        "course_id": record.course_id,
        "lecturer_id": record.lecturer_id,
        "department_id": record.department_id,
        "academic_session": record.academic_session,
        "semester": record.semester,
        "day_of_week": record.day_of_week,
        "start_time": record.start_time.strftime("%H:%M"),
        "end_time": record.end_time.strftime("%H:%M"),
        "classroom": record.classroom,
        "created_at": record.created_at
    }


def validate_timetable(data, db, exclude_id=None):
    course = db.query(CourseDB).filter(
        CourseDB.id == data.course_id,
        CourseDB.is_active == True
    ).first()

    lecturer = db.query(LecturerDB).filter(
        LecturerDB.id == data.lecturer_id,
        LecturerDB.is_active == 1
    ).first()

    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == data.department_id
    ).first()

    if not course or not lecturer or not department:
        raise HTTPException(
            404, "Course, lecturer or department not found"
        )

    day = data.day_of_week.strip().capitalize()
    if day not in VALID_DAYS:
        raise HTTPException(400, "Invalid day of the week")

    if data.start_time >= data.end_time:
        raise HTTPException(400, "End time must be later than start time")

    session_name = data.academic_session.strip()
    semester_name = data.semester.strip()
    classroom = data.classroom.strip()

    if not session_name or not semester_name or not classroom:
        raise HTTPException(400, "Required fields cannot be empty")

    query = db.query(TimetableDB).filter(
        TimetableDB.academic_session == session_name,
        TimetableDB.semester == semester_name,
        TimetableDB.day_of_week == day,
        TimetableDB.start_time < data.end_time,
        TimetableDB.end_time > data.start_time,
        (
            (TimetableDB.lecturer_id == data.lecturer_id) |
            (TimetableDB.classroom == classroom)
        )
    )

    if exclude_id is not None:
        query = query.filter(TimetableDB.id != exclude_id)

    if query.first():
        raise HTTPException(
            409, "Lecturer or classroom has a timetable conflict"
        )

    return day, session_name, semester_name, classroom


@router.post("/", dependencies=[Depends(require_admin)])
def create_timetable(
    data: TimetableCreate,
    db: Session = Depends(get_db)
):
    day, session_name, semester_name, classroom = validate_timetable(
        data, db
    )

    record = TimetableDB(
        course_id=data.course_id,
        lecturer_id=data.lecturer_id,
        department_id=data.department_id,
        academic_session=session_name,
        semester=semester_name,
        day_of_week=day,
        start_time=data.start_time,
        end_time=data.end_time,
        classroom=classroom
    )

    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "message": "Timetable created successfully",
        "timetable": timetable_response(record, db)
    }


@router.get("/")
def get_timetables(
    academic_session: str | None = None,
    semester: str | None = None,
    department_id: int | None = None,
    course_id: int | None = None,
    lecturer_id: int | None = None,
    db: Session = Depends(get_db),
    current=Depends(require_admin_or_lecturer)
):
    query = db.query(TimetableDB)

    if current["role"] == "lecturer":
        query = query.filter(
            TimetableDB.lecturer_id == current["id"]
        )
    elif lecturer_id:
        query = query.filter(
            TimetableDB.lecturer_id == lecturer_id
        )

    if academic_session:
        query = query.filter(
            TimetableDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(TimetableDB.semester == semester)

    if department_id:
        query = query.filter(
            TimetableDB.department_id == department_id
        )

    if course_id:
        query = query.filter(TimetableDB.course_id == course_id)

    records = query.order_by(
        TimetableDB.day_of_week,
        TimetableDB.start_time
    ).all()

    return [timetable_response(record, db) for record in records]


@router.get("/{timetable_id}")
def get_timetable(
    timetable_id: int,
    db: Session = Depends(get_db),
    current=Depends(require_admin_or_lecturer)
):
    query = db.query(TimetableDB).filter(
        TimetableDB.id == timetable_id
    )

    if current["role"] == "lecturer":
        query = query.filter(
            TimetableDB.lecturer_id == current["id"]
        )

    record = query.first()

    if not record:
        raise HTTPException(404, "Timetable not found")

    return timetable_response(record, db)


@router.put("/{timetable_id}", dependencies=[Depends(require_admin)])
def update_timetable(
    timetable_id: int,
    data: TimetableCreate,
    db: Session = Depends(get_db)
):
    record = db.query(TimetableDB).filter(
        TimetableDB.id == timetable_id
    ).first()

    if not record:
        raise HTTPException(404, "Timetable not found")

    day, session_name, semester_name, classroom = validate_timetable(
        data, db, exclude_id=timetable_id
    )

    record.course_id = data.course_id
    record.lecturer_id = data.lecturer_id
    record.department_id = data.department_id
    record.academic_session = session_name
    record.semester = semester_name
    record.day_of_week = day
    record.start_time = data.start_time
    record.end_time = data.end_time
    record.classroom = classroom

    db.commit()
    db.refresh(record)

    return {
        "message": "Timetable updated successfully",
        "timetable": timetable_response(record, db)
    }


@router.delete(
    "/{timetable_id}",
    dependencies=[Depends(require_admin)]
)
def delete_timetable(
    timetable_id: int,
    db: Session = Depends(get_db)
):
    record = db.query(TimetableDB).filter(
        TimetableDB.id == timetable_id
    ).first()

    if not record:
        raise HTTPException(404, "Timetable not found")

    db.delete(record)
    db.commit()

    return {"message": "Timetable deleted successfully"}
