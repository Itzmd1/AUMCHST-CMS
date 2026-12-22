
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.course import CourseDB
from backend.models.department import DepartmentDB
from backend.models.programme import ProgrammeDB
from backend.models.level import LevelDB
from backend.auth import require_admin


router = APIRouter(
    prefix="/courses",
    tags=["Course Management"]
)


class CourseCreate(BaseModel):
    course_name: str = Field(min_length=2, max_length=150)
    course_code: str = Field(min_length=2, max_length=30)
    department_id: int
    programme_id: int
    level_id: int
    duration: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)


class CourseUpdate(BaseModel):
    course_name: str | None = Field(default=None, min_length=2, max_length=150)
    course_code: str | None = Field(default=None, min_length=2, max_length=30)
    department_id: int | None = None
    programme_id: int | None = None
    level_id: int | None = None
    duration: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


def validate_hierarchy(db, department_id, programme_id, level_id):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(404, "Active department not found")

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(404, "Active programme not found")

    if programme.department_id != department_id:
        raise HTTPException(
            400,
            "The selected programme does not belong to this department"
        )

    level = db.query(LevelDB).filter(
        LevelDB.id == level_id,
        LevelDB.is_active == 1
    ).first()

    if not level:
        raise HTTPException(404, "Active level not found")

    if level.programme_id != programme_id:
        raise HTTPException(
            400,
            "The selected level does not belong to this programme"
        )

    return department, programme, level


def serialize_course(course):
    return {
        "id": course.id,
        "course_name": course.course_name,
        "course_code": course.course_code,
        "department_id": course.department_id,
        "department_name": (
            course.department.name
            if course.department else None
        ),
        "programme_id": course.programme_id,
        "programme_name": (
            course.programme.programme_name
            if course.programme else None
        ),
        "level_id": course.level_id,
        "level_name": (
            course.level.level_name
            if course.level else None
        ),
        "duration": course.duration,
        "description": course.description or "",
        "is_active": bool(course.is_active)
    }


@router.post("/register")
def register_course(
    data: CourseCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    name = data.course_name.strip()
    code = data.course_code.strip().upper()

    if not name or not code:
        raise HTTPException(400, "Course name and code are required")

    validate_hierarchy(
        db,
        data.department_id,
        data.programme_id,
        data.level_id
    )

    existing = db.query(CourseDB).filter(
        CourseDB.course_code == code
    ).first()

    if existing:
        raise HTTPException(409, "Course code already exists")

    course = CourseDB(
        course_name=name,
        course_code=code,
        department_id=data.department_id,
        programme_id=data.programme_id,
        level_id=data.level_id,
        duration=data.duration.strip(),
        description=data.description.strip(),
        is_active=1
    )

    try:
        db.add(course)
        db.commit()
        db.refresh(course)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not register course")

    return {
        "message": "Course registered successfully",
        "course": serialize_course(course)
    }


@router.get("/")
def get_courses(db: Session = Depends(get_db)):
    courses = db.query(CourseDB).filter(
        CourseDB.is_active == 1
    ).order_by(CourseDB.course_name).all()

    return [serialize_course(item) for item in courses]


@router.get("/admin/all")
def get_all_courses(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    courses = db.query(CourseDB).order_by(
        CourseDB.course_name
    ).all()

    return [serialize_course(item) for item in courses]


@router.get("/{course_id}")
def get_course(
    course_id: int,
    db: Session = Depends(get_db)
):
    course = db.query(CourseDB).filter(
        CourseDB.id == course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(404, "Course not found")

    return serialize_course(course)


@router.put("/{course_id}")
def update_course(
    course_id: int,
    data: CourseUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    course = db.query(CourseDB).filter(
        CourseDB.id == course_id
    ).first()

    if not course:
        raise HTTPException(404, "Course not found")

    updates = data.dict(exclude_unset=True)

    new_department_id = updates.get(
        "department_id",
        course.department_id
    )
    new_programme_id = updates.get(
        "programme_id",
        course.programme_id
    )
    new_level_id = updates.get(
        "level_id",
        course.level_id
    )

    hierarchy_changed = any(
        key in updates
        for key in ("programme_id", "level_id")
    )

    has_hierarchy = (
        course.programme_id is not None
        or course.level_id is not None
    )

    if hierarchy_changed or has_hierarchy:
        if (
            new_programme_id is None
            or new_level_id is None
        ):
            raise HTTPException(
                400,
                "Department, programme and level must be selected together"
            )

        validate_hierarchy(
            db,
            new_department_id,
            new_programme_id,
            new_level_id
        )
    else:
        department = db.query(DepartmentDB).filter(
            DepartmentDB.id == new_department_id,
            DepartmentDB.is_active == 1
        ).first()

        if not department:
            raise HTTPException(404, "Active department not found")

    if "course_name" in updates:
        updates["course_name"] = updates["course_name"].strip()

    if "course_code" in updates:
        updates["course_code"] = updates["course_code"].strip().upper()

        existing = db.query(CourseDB).filter(
            CourseDB.course_code == updates["course_code"],
            CourseDB.id != course_id
        ).first()

        if existing:
            raise HTTPException(409, "Course code already exists")

    if "duration" in updates and updates["duration"] is not None:
        updates["duration"] = updates["duration"].strip()

    if "description" in updates and updates["description"] is not None:
        updates["description"] = updates["description"].strip()

    for key, value in updates.items():
        setattr(course, key, value)

    try:
        db.commit()
        db.refresh(course)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not update course")

    return {
        "message": "Course updated successfully",
        "course": serialize_course(course)
    }


@router.patch("/{course_id}/status")
def update_course_status(
    course_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    course = db.query(CourseDB).filter(
        CourseDB.id == course_id
    ).first()

    if not course:
        raise HTTPException(404, "Course not found")

    if is_active:
        if (
            course.programme_id is not None
            or course.level_id is not None
        ):
            if (
                course.programme_id is None
                or course.level_id is None
            ):
                raise HTTPException(
                    400,
                    "Course hierarchy is incomplete"
                )

            validate_hierarchy(
                db,
                course.department_id,
                course.programme_id,
                course.level_id
            )
        else:
            department = db.query(DepartmentDB).filter(
                DepartmentDB.id == course.department_id,
                DepartmentDB.is_active == 1
            ).first()

            if not department:
                raise HTTPException(
                    400,
                    "The course department is inactive"
                )

    course.is_active = 1 if is_active else 0

    try:
        db.commit()
        db.refresh(course)
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not update course status")

    return {
        "message": "Course status updated successfully",
        "course": serialize_course(course)
    }
