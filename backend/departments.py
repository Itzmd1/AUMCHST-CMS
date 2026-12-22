from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.department import DepartmentDB
from backend.auth import require_admin

router = APIRouter(
    prefix="/departments",
    tags=["Department Management"]
)


# ==============================
# REQUEST SCHEMAS
# ==============================

class DepartmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str = Field(default="", max_length=2000)


class DepartmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=2000)


# ==============================
# RESPONSE SERIALIZER
# ==============================

def serialize_department(department):
    return {
        "id": department.id,
        "department_code": department.department_code,
        "name": department.name,
        "description": department.description,
        "is_active": bool(department.is_active)
    }


# ==============================
# REGISTER DEPARTMENT
# ADMIN ONLY
# ==============================

@router.post("/register")
def register_department(
    data: DepartmentCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    name = data.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Department name is required"
        )

    existing = db.query(DepartmentDB).filter(
        DepartmentDB.name.ilike(name)
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Department already exists"
        )

    department = DepartmentDB(
        department_code="AUM-DEP-" + uuid4().hex[:8].upper(),
        name=name,
        description=data.description.strip(),
        is_active=1
    )

    try:
        db.add(department)
        db.commit()
        db.refresh(department)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not register department"
        )

    return {
        "message": "Department registered successfully",
        **serialize_department(department)
    }


# ==============================
# LIST ACTIVE DEPARTMENTS
# PUBLIC
# ==============================

@router.get("/")
def get_departments(
    db: Session = Depends(get_db)
):
    departments = db.query(DepartmentDB).filter(
        DepartmentDB.is_active == 1
    ).order_by(
        DepartmentDB.name
    ).all()

    return [
        serialize_department(item)
        for item in departments
    ]


# ==============================
# LIST ALL DEPARTMENTS
# ADMIN ONLY
# ==============================

@router.get("/admin/all")
def get_all_departments(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    departments = db.query(DepartmentDB).order_by(
        DepartmentDB.name
    ).all()

    return [
        serialize_department(item)
        for item in departments
    ]


# ==============================
# GET SINGLE DEPARTMENT
# PUBLIC
# ==============================

@router.get("/{department_id}")
def get_department(
    department_id: int,
    db: Session = Depends(get_db)
):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    return serialize_department(department)


# ==============================
# UPDATE DEPARTMENT
# ADMIN ONLY
# ==============================

@router.put("/{department_id}")
def update_department(
    department_id: int,
    data: DepartmentUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id
    ).first()

    if not department:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    updates = data.dict(exclude_unset=True)

    if "name" in updates:
        name = (updates["name"] or "").strip()

        if not name:
            raise HTTPException(
                status_code=400,
                detail="Department name is required"
            )

        duplicate = db.query(DepartmentDB).filter(
            DepartmentDB.name.ilike(name),
            DepartmentDB.id != department_id
        ).first()

        if duplicate:
            raise HTTPException(
                status_code=409,
                detail="Department name already exists"
            )

        department.name = name

    if "description" in updates:
        department.description = (
            updates["description"] or ""
        ).strip()

    try:
        db.commit()
        db.refresh(department)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not update department"
        )

    return {
        "message": "Department updated successfully",
        **serialize_department(department)
    }


# ==============================
# ACTIVATE / DEACTIVATE
# ADMIN ONLY
# ==============================

@router.patch("/{department_id}/status")
def update_department_status(
    department_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id
    ).first()

    if not department:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    department.is_active = 1 if is_active else 0

    try:
        db.commit()
        db.refresh(department)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not update department status"
        )

    return {
        "message": "Department status updated successfully",
        **serialize_department(department)
    }
