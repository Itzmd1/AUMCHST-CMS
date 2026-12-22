from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.level import LevelDB
from backend.models.programme import ProgrammeDB


router = APIRouter(
    prefix="/levels",
    tags=["Level Management"]
)


class LevelCreate(BaseModel):
    level_code: str = Field(min_length=1, max_length=30)
    level_name: str = Field(min_length=1, max_length=100)
    programme_id: int
    display_order: int = Field(default=1, ge=1)


class LevelUpdate(BaseModel):
    level_code: str | None = Field(default=None, max_length=30)
    level_name: str | None = Field(default=None, max_length=100)
    programme_id: int | None = None
    display_order: int | None = Field(default=None, ge=1)


def serialize_level(level):
    return {
        "id": level.id,
        "level_code": level.level_code,
        "level_name": level.level_name,
        "programme_id": level.programme_id,
        "programme_name": (
            level.programme.programme_name if level.programme else None
        ),
        "display_order": level.display_order,
        "is_active": bool(level.is_active)
    }


def validate_programme(db, programme_id):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(
            status_code=404,
            detail="Active programme not found"
        )

    return programme


def check_duplicate(
    db,
    programme_id,
    level_code,
    level_name,
    exclude_id=None
):
    query = db.query(LevelDB).filter(
        LevelDB.programme_id == programme_id
    )

    if exclude_id is not None:
        query = query.filter(LevelDB.id != exclude_id)

    if query.filter(
        LevelDB.level_code == level_code
    ).first():
        raise HTTPException(
            status_code=409,
            detail="Level code already exists in this programme"
        )

    if query.filter(
        LevelDB.level_name == level_name
    ).first():
        raise HTTPException(
            status_code=409,
            detail="Level name already exists in this programme"
        )


@router.get("/")
def get_levels(
    programme_id: int | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(LevelDB).filter(
        LevelDB.is_active == 1
    )

    if programme_id is not None:
        query = query.filter(
            LevelDB.programme_id == programme_id
        )

    levels = query.order_by(
        LevelDB.programme_id,
        LevelDB.display_order,
        LevelDB.id
    ).all()

    return [serialize_level(level) for level in levels]


@router.get("/admin/all")
def get_all_levels(
    programme_id: int | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(LevelDB)

    if programme_id is not None:
        query = query.filter(
            LevelDB.programme_id == programme_id
        )

    levels = query.order_by(
        LevelDB.programme_id,
        LevelDB.display_order,
        LevelDB.id
    ).all()

    return [serialize_level(level) for level in levels]


@router.post("/register")
def register_level(
    data: LevelCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    programme = validate_programme(db, data.programme_id)

    code = data.level_code.strip().upper()
    name = data.level_name.strip()

    if not code or not name:
        raise HTTPException(
            status_code=400,
            detail="Level code and name are required"
        )

    check_duplicate(
        db,
        programme.id,
        code,
        name
    )

    level = LevelDB(
        level_code=code,
        level_name=name,
        programme_id=programme.id,
        display_order=data.display_order,
        is_active=1
    )

    try:
        db.add(level)
        db.commit()
        db.refresh(level)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not register level"
        )

    return {
        "message": "Level registered successfully",
        "level": serialize_level(level)
    }


@router.put("/{level_id}")
def update_level(
    level_id: int,
    data: LevelUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    level = db.query(LevelDB).filter(
        LevelDB.id == level_id
    ).first()

    if not level:
        raise HTTPException(
            status_code=404,
            detail="Level not found"
        )

    updates = data.dict(exclude_unset=True)

    programme_id = updates.get(
        "programme_id",
        level.programme_id
    )

    if programme_id is None:
        raise HTTPException(
            status_code=400,
            detail="Programme is required"
        )

    validate_programme(db, programme_id)

    code = updates.get("level_code", level.level_code)
    name = updates.get("level_name", level.level_name)

    code = code.strip().upper() if code is not None else ""
    name = name.strip() if name is not None else ""

    if not code or not name:
        raise HTTPException(
            status_code=400,
            detail="Level code and name are required"
        )

    check_duplicate(
        db,
        programme_id,
        code,
        name,
        exclude_id=level.id
    )

    level.level_code = code
    level.level_name = name
    level.programme_id = programme_id

    if updates.get("display_order") is not None:
        level.display_order = updates["display_order"]

    try:
        db.commit()
        db.refresh(level)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not update level"
        )

    return {
        "message": "Level updated successfully",
        "level": serialize_level(level)
    }


@router.patch("/{level_id}/status")
def update_level_status(
    level_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    level = db.query(LevelDB).filter(
        LevelDB.id == level_id
    ).first()

    if not level:
        raise HTTPException(
            status_code=404,
            detail="Level not found"
        )

    if is_active:
        validate_programme(db, level.programme_id)

    level.is_active = 1 if is_active else 0

    try:
        db.commit()
        db.refresh(level)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not update level status"
        )

    return {
        "message": "Level status updated successfully",
        "level": serialize_level(level)
    }
