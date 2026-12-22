from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, EmailStr
from sqlalchemy.orm import Session
from sqlalchemy import or_

from backend.database import get_db
from backend.auth import require_admin
from backend.models.staff import StaffDB


router = APIRouter(
    prefix="/staff",
    tags=["Staff Management"]
)


class StaffCreate(BaseModel):
    employee_id: str = Field(min_length=2, max_length=50)
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=5, max_length=20)
    gender: str | None = None
    department: str
    designation: str
    staff_category: str
    employment_type: str
    employment_date: date
    qualification: str | None = None
    address: str | None = None


class StaffUpdate(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    gender: str | None = None
    department: str | None = None
    designation: str | None = None
    staff_category: str | None = None
    employment_type: str | None = None
    employment_date: date | None = None
    qualification: str | None = None
    address: str | None = None
    status: str | None = None


def staff_data(staff):
    return {
        "id": staff.id,
        "employee_id": staff.employee_id,
        "full_name": staff.full_name,
        "email": staff.email,
        "phone": staff.phone,
        "gender": staff.gender,
        "department": staff.department,
        "designation": staff.designation,
        "staff_category": staff.staff_category,
        "employment_type": staff.employment_type,
        "employment_date": staff.employment_date,
        "qualification": staff.qualification,
        "address": staff.address,
        "status": staff.status,
        "created_at": staff.created_at
    }


@router.post("/")
def create_staff(
    data: StaffCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    existing = db.query(StaffDB).filter(
        or_(
            StaffDB.employee_id == data.employee_id,
            StaffDB.email == str(data.email)
        )
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Employee ID or email already exists"
        )

    staff = StaffDB(**data.dict())
    db.add(staff)
    db.commit()
    db.refresh(staff)

    return {
        "message": "Staff registered successfully",
        "staff": staff_data(staff)
    }


@router.get("/")
def get_staff(
    search: str | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(StaffDB)

    if search:
        term = f"%{search}%"
        query = query.filter(
            or_(
                StaffDB.employee_id.ilike(term),
                StaffDB.full_name.ilike(term),
                StaffDB.email.ilike(term),
                StaffDB.department.ilike(term),
                StaffDB.designation.ilike(term)
            )
        )

    if status:
        query = query.filter(StaffDB.status == status)

    records = query.order_by(StaffDB.full_name).all()

    return [staff_data(item) for item in records]


@router.get("/summary")
def staff_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total = db.query(StaffDB).count()
    active = db.query(StaffDB).filter(
        StaffDB.status == "active"
    ).count()
    inactive = db.query(StaffDB).filter(
        StaffDB.status == "inactive"
    ).count()

    return {
        "total_staff": total,
        "active_staff": active,
        "inactive_staff": inactive
    }


@router.get("/{staff_id}")
def get_staff_by_id(
    staff_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    staff = db.query(StaffDB).filter(
        StaffDB.id == staff_id
    ).first()

    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")

    return staff_data(staff)


@router.put("/{staff_id}")
def update_staff(
    staff_id: int,
    data: StaffUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    staff = db.query(StaffDB).filter(
        StaffDB.id == staff_id
    ).first()

    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")

    updates = data.dict(exclude_unset=True)

    if updates.get("status") not in (None, "active", "inactive", "suspended"):
        raise HTTPException(status_code=400, detail="Invalid staff status")

    if "email" in updates and updates["email"]:
        updates["email"] = str(updates["email"])

    for field, value in updates.items():
        setattr(staff, field, value)

    db.commit()
    db.refresh(staff)

    return {
        "message": "Staff information updated successfully",
        "staff": staff_data(staff)
    }


@router.delete("/{staff_id}")
def delete_staff(
    staff_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    staff = db.query(StaffDB).filter(
        StaffDB.id == staff_id
    ).first()

    if not staff:
        raise HTTPException(status_code=404, detail="Staff not found")

    db.delete(staff)
    db.commit()

    return {"message": "Staff record deleted successfully"}
