from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.department import DepartmentDB
from backend.models.programme import ProgrammeDB
from backend.models.level import LevelDB
from backend.models.student import StudentDB
from backend.models.academic_calendar import AcademicCalendarDB
from backend.models.student_promotion import StudentPromotionDB
from backend.models.student_registration_history import StudentRegistrationHistoryDB

router = APIRouter(
    prefix="/student-promotions",
    tags=["Student Promotions"]
)


class PromotionRequest(BaseModel):
    student_ids: List[int]
    programme_id: int
    from_level_id: int
    academic_session: str = Field(min_length=4, max_length=30)
    reason: str = Field(
        default="Promotion to the next academic level.",
        max_length=500
    )


@router.get("/options")
def promotion_options(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    departments = db.query(DepartmentDB).filter(
        DepartmentDB.is_active == 1
    ).order_by(DepartmentDB.name).all()

    programmes = db.query(ProgrammeDB).filter(
        ProgrammeDB.is_active == 1
    ).order_by(ProgrammeDB.programme_name).all()

    levels = db.query(LevelDB).filter(
        LevelDB.is_active == 1
    ).order_by(
        LevelDB.programme_id,
        LevelDB.display_order
    ).all()

    sessions = db.query(
        AcademicCalendarDB.academic_session
    ).filter(
        AcademicCalendarDB.academic_session.isnot(None),
        AcademicCalendarDB.academic_session != ""
    ).distinct().order_by(
        AcademicCalendarDB.academic_session.desc()
    ).all()

    return {
        "departments": [
            {"id": d.id, "name": d.name}
            for d in departments
        ],
        "programmes": [
            {
                "id": p.id,
                "name": p.programme_name,
                "department_id": p.department_id
            }
            for p in programmes
        ],
        "levels": [
            {
                "id": level.id,
                "name": level.level_name,
                "programme_id": level.programme_id,
                "display_order": level.display_order
            }
            for level in levels
        ],
        "sessions": [row[0] for row in sessions]
    }


@router.get("/students")
def promotion_students(
    department_id: int,
    programme_id: int,
    level_id: int,
    academic_session: str = Query(min_length=4, max_length=30),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.department_id == department_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(
            400,
            "The selected programme does not belong to this department."
        )

    level = db.query(LevelDB).filter(
        LevelDB.id == level_id,
        LevelDB.programme_id == programme_id,
        LevelDB.is_active == 1
    ).first()

    if not level:
        raise HTTPException(
            400,
            "Select a valid current level for this programme."
        )

    next_level = db.query(LevelDB).filter(
        LevelDB.programme_id == programme_id,
        LevelDB.is_active == 1,
        LevelDB.display_order > level.display_order
    ).order_by(LevelDB.display_order).first()

    if not next_level:
        return {
            "students": [],
            "next_level": None,
            "message": "There is no higher level in this programme."
        }

    promoted_ids = db.query(
        StudentPromotionDB.student_id
    ).filter(
        StudentPromotionDB.academic_session == academic_session
    ).subquery()

    students = db.query(StudentDB).filter(
        StudentDB.is_active.is_(True),
        StudentDB.programme_id == programme_id,
        StudentDB.level_id == level_id,
        ~StudentDB.id.in_(promoted_ids)
    ).order_by(StudentDB.full_name).all()

    return {
        "students": [
            {
                "id": student.id,
                "registration_number": student.registration_number,
                "full_name": student.full_name,
                "email": student.email,
                "programme_name": programme.programme_name,
                "level_name": level.level_name
            }
            for student in students
        ],
        "next_level": {
            "id": next_level.id,
            "name": next_level.level_name
        },
        "message": f"{len(students)} eligible student(s) found."
    }


@router.post("/promote")
def promote_students(
    data: PromotionRequest,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    session_name = data.academic_session.strip()

    if not session_name:
        raise HTTPException(400, "Academic session is required.")

    if len(set(data.student_ids)) != len(data.student_ids):
        raise HTTPException(400, "Duplicate student IDs were submitted.")

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == data.programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(
            400,
            "The selected programme is invalid or inactive."
        )

    current_level = db.query(LevelDB).filter(
        LevelDB.id == data.from_level_id,
        LevelDB.programme_id == data.programme_id,
        LevelDB.is_active == 1
    ).first()

    if not current_level:
        raise HTTPException(400, "The selected current level is invalid.")

    next_level = db.query(LevelDB).filter(
        LevelDB.programme_id == data.programme_id,
        LevelDB.is_active == 1,
        LevelDB.display_order > current_level.display_order
    ).order_by(LevelDB.display_order).first()

    if not next_level:
        raise HTTPException(
            400,
            "There is no next level for this programme."
        )

    students = db.query(StudentDB).filter(
        StudentDB.id.in_(data.student_ids),
        StudentDB.is_active.is_(True),
        StudentDB.programme_id == data.programme_id,
        StudentDB.level_id == data.from_level_id
    ).all()

    if len(students) != len(data.student_ids):
        raise HTTPException(
            409,
            "One or more selected students are inactive, missing, or no longer in the selected programme and level. Refresh the student list."
        )

    existing = db.query(StudentPromotionDB.student_id).filter(
        StudentPromotionDB.student_id.in_(data.student_ids),
        StudentPromotionDB.academic_session == session_name
    ).all()

    if existing:
        raise HTTPException(
            409,
            "One or more selected students have already been promoted in this academic session."
        )

    actor = str(admin.get("id", "admin"))
    reason = data.reason.strip() or "Promotion to the next academic level."

    try:
        for student in students:
            old_level_id = student.level_id
            student.level_id = next_level.id

            db.add(StudentPromotionDB(
                student_id=student.id,
                programme_id=programme.id,
                from_level_id=old_level_id,
                to_level_id=next_level.id,
                academic_session=session_name,
                reason=reason,
                promoted_by=actor
            ))

            db.add(StudentRegistrationHistoryDB(
                student_id=student.id,
                old_registration_number=student.registration_number,
                new_registration_number=student.registration_number,
                old_programme_id=student.programme_id,
                new_programme_id=student.programme_id,
                old_level_id=old_level_id,
                new_level_id=next_level.id,
                changed_by=actor,
                reason=f"Promotion ({session_name}): {reason}"
            ))

        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "message": f"Successfully promoted {len(students)} student(s).",
        "promoted_count": len(students),
        "academic_session": session_name,
        "from_level": current_level.level_name,
        "to_level": next_level.level_name
    }


@router.get("/history")
def promotion_history(
    academic_session: str = None,
    programme_id: int = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(
        StudentPromotionDB,
        StudentDB,
        LevelDB,
        ProgrammeDB
    ).join(
        StudentDB,
        StudentPromotionDB.student_id == StudentDB.id
    ).join(
        LevelDB,
        StudentPromotionDB.to_level_id == LevelDB.id
    ).join(
        ProgrammeDB,
        StudentPromotionDB.programme_id == ProgrammeDB.id
    )

    if academic_session:
        query = query.filter(
            StudentPromotionDB.academic_session == academic_session
        )

    if programme_id:
        query = query.filter(
            StudentPromotionDB.programme_id == programme_id
        )

    rows = query.order_by(
        StudentPromotionDB.promoted_at.desc()
    ).limit(500).all()

    output = []

    for promotion, student, target_level, programme in rows:
        old_level_name = db.query(LevelDB.level_name).filter(
            LevelDB.id == promotion.from_level_id
        ).scalar()

        output.append({
            "id": promotion.id,
            "student_id": student.id,
            "registration_number": student.registration_number,
            "full_name": student.full_name,
            "programme_name": programme.programme_name,
            "from_level_name": old_level_name,
            "to_level_name": target_level.level_name,
            "academic_session": promotion.academic_session,
            "reason": promotion.reason,
            "promoted_by": promotion.promoted_by,
            "promoted_at": (
                promotion.promoted_at.isoformat()
                if promotion.promoted_at else None
            )
        })

    return output
