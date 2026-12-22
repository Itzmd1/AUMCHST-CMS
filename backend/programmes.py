
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.programme import ProgrammeDB
from backend.models.department import DepartmentDB
from backend.auth import require_admin


router = APIRouter(
    prefix="/programmes",
    tags=["Programme Management"]
)


class ProgrammeCreate(BaseModel):
    programme_name: str = Field(min_length=2, max_length=150)
    department_id: int
    duration: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)


class ProgrammeUpdate(BaseModel):
    programme_name: str | None = Field(default=None, min_length=2, max_length=150)
    department_id: int | None = None
    duration: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)


def serialize_programme(programme):
    return {
        "id": programme.id,
        "programme_code": programme.programme_code,
        "programme_name": programme.programme_name,
        "department_id": programme.department_id,
        "department_name": (
            programme.department.name if programme.department else None
        ),
        "duration": programme.duration,
        "description": programme.description,
        "is_active": bool(programme.is_active)
    }


@router.post("/register")
def register_programme(
    data: ProgrammeCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    name = data.programme_name.strip()
    duration = data.duration.strip()

    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == data.department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(status_code=404, detail="Active department not found")

    existing = db.query(ProgrammeDB).filter(
        ProgrammeDB.department_id == data.department_id,
        ProgrammeDB.programme_name.ilike(name)
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="Programme already exists in this department")

    programme = ProgrammeDB(
        programme_code="AUM-PRG-" + uuid4().hex[:8].upper(),
        programme_name=name,
        department_id=data.department_id,
        duration=duration,
        description=data.description.strip(),
        is_active=1
    )

    try:
        db.add(programme)
        db.commit()
        db.refresh(programme)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Could not register programme")

    return {
        "message": "Programme registered successfully",
        **serialize_programme(programme)
    }


@router.get("/admin/all")
def get_all_programmes(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    programmes = db.query(ProgrammeDB).order_by(ProgrammeDB.id.asc()).all()
    return [serialize_programme(item) for item in programmes]


@router.get("/")
def get_programmes(db: Session = Depends(get_db)):
    programmes = db.query(ProgrammeDB).filter(
        ProgrammeDB.is_active == 1
    ).order_by(ProgrammeDB.id.asc()).all()

    return [serialize_programme(item) for item in programmes]


@router.get("/{programme_id}")
def get_programme(
    programme_id: int,
    db: Session = Depends(get_db)
):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id,
        ProgrammeDB.is_active == 1
    ).first()

    if not programme:
        raise HTTPException(status_code=404, detail="Programme not found")

    return serialize_programme(programme)


@router.put("/{programme_id}")
def update_programme(
    programme_id: int,
    data: ProgrammeUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id
    ).first()

    if not programme:
        raise HTTPException(status_code=404, detail="Programme not found")

    updates = data.dict(exclude_unset=True)

    if "programme_name" in updates:
        updates["programme_name"] = updates["programme_name"].strip()

    if "duration" in updates:
        updates["duration"] = updates["duration"].strip()

    if "description" in updates:
        updates["description"] = (updates["description"] or "").strip()

    new_name = updates.get("programme_name", programme.programme_name)
    new_department = updates.get("department_id", programme.department_id)

    if "department_id" in updates:
        department = db.query(DepartmentDB).filter(
            DepartmentDB.id == new_department,
            DepartmentDB.is_active == 1
        ).first()

        if not department:
            raise HTTPException(status_code=404, detail="Active department not found")

    duplicate = db.query(ProgrammeDB).filter(
        ProgrammeDB.department_id == new_department,
        ProgrammeDB.programme_name.ilike(new_name),
        ProgrammeDB.id != programme_id
    ).first()

    if duplicate:
        raise HTTPException(status_code=409, detail="Programme already exists in this department")

    try:
        for key, value in updates.items():
            setattr(programme, key, value)
        db.commit()
        db.refresh(programme)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Could not update programme")

    return {
        "message": "Programme updated successfully",
        **serialize_programme(programme)
    }


@router.patch("/{programme_id}/status")
def change_programme_status(
    programme_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id
    ).first()

    if not programme:
        raise HTTPException(status_code=404, detail="Programme not found")

    programme.is_active = 1 if is_active else 0

    try:
        db.commit()
        db.refresh(programme)
    except Exception:
        db.rollback()
        raise HTTPException(status_code=400, detail="Could not change programme status")

    return {
        "message": "Programme status updated successfully",
        **serialize_programme(programme)
    }

