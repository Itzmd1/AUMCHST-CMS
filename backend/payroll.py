from datetime import date
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.payroll import PayrollDB
from backend.models.staff import StaffDB
from backend.models.lecturer import LecturerDB


router = APIRouter(
    prefix="/payroll",
    tags=["Payroll Management"]
)


class PayrollCreate(BaseModel):
    employee_type: str = "staff"
    staff_id: int | None = None
    lecturer_id: int | None = None

    basic_salary: Decimal = Field(gt=0)
    allowances: Decimal = Field(default=Decimal("0"), ge=0)
    bonuses: Decimal = Field(default=Decimal("0"), ge=0)
    deductions: Decimal = Field(default=Decimal("0"), ge=0)
    payment_month: str = Field(min_length=3, max_length=20)


class PayrollUpdate(BaseModel):
    basic_salary: Decimal | None = Field(default=None, gt=0)
    allowances: Decimal | None = Field(default=None, ge=0)
    bonuses: Decimal | None = Field(default=None, ge=0)
    deductions: Decimal | None = Field(default=None, ge=0)
    payment_month: str | None = None
    payment_date: date | None = None
    payment_method: str | None = None
    payment_status: str | None = None


def get_employee(db, payroll):
    if payroll.employee_type == "lecturer":
        return db.query(LecturerDB).filter(
            LecturerDB.id == payroll.lecturer_id
        ).first()

    return db.query(StaffDB).filter(
        StaffDB.id == payroll.staff_id
    ).first()


def payroll_response(payroll, employee=None):
    is_lecturer = payroll.employee_type == "lecturer"

    public_employee_id = None
    employee_name = None

    if employee:
        public_employee_id = (
            employee.lecturer_id
            if is_lecturer
            else employee.employee_id
        )
        employee_name = employee.full_name

    return {
        "id": payroll.id,
        "employee_type": payroll.employee_type,
        "staff_id": payroll.staff_id,
        "lecturer_id": payroll.lecturer_id,
        "employee_id": public_employee_id,
        "employee_name": employee_name,
        "staff_name": employee_name,
        "payroll_reference": payroll.payroll_reference,
        "basic_salary": float(payroll.basic_salary),
        "allowances": float(payroll.allowances),
        "bonuses": float(payroll.bonuses),
        "deductions": float(payroll.deductions),
        "gross_salary": float(payroll.gross_salary),
        "net_salary": float(payroll.net_salary),
        "payment_month": payroll.payment_month,
        "payment_date": payroll.payment_date,
        "payment_method": payroll.payment_method,
        "payment_status": payroll.payment_status,
        "created_at": payroll.created_at
    }


def calculate_salary(basic, allowances, bonuses, deductions):
    gross = basic + allowances + bonuses
    net = gross - deductions

    if net < 0:
        raise HTTPException(
            status_code=400,
            detail="Deductions cannot exceed gross salary."
        )

    return gross, net


def validate_employee(db, employee_type, employee_id):
    if employee_type == "staff":
        employee = db.query(StaffDB).filter(
            StaffDB.id == employee_id
        ).first()

        if not employee:
            raise HTTPException(404, "Staff not found.")

        if employee.status != "active":
            raise HTTPException(
                400,
                "Payroll can only be created for active staff."
            )

        return employee

    if employee_type == "lecturer":
        employee = db.query(LecturerDB).filter(
            LecturerDB.id == employee_id
        ).first()

        if not employee:
            raise HTTPException(404, "Lecturer not found.")

        if not employee.is_active:
            raise HTTPException(
                400,
                "Payroll can only be created for active lecturers."
            )

        return employee

    raise HTTPException(
        400,
        "Employee type must be staff or lecturer."
    )


@router.post("/")
def create_payroll(
    data: PayrollCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    employee_type = data.employee_type.strip().lower()

    if employee_type == "staff":
        if not data.staff_id or data.lecturer_id is not None:
            raise HTTPException(
                400,
                "Select one staff member only."
            )
        employee_id = data.staff_id

    elif employee_type == "lecturer":
        if not data.lecturer_id or data.staff_id is not None:
            raise HTTPException(
                400,
                "Select one lecturer only."
            )
        employee_id = data.lecturer_id

    else:
        raise HTTPException(
            400,
            "Employee type must be staff or lecturer."
        )

    employee = validate_employee(
        db,
        employee_type,
        employee_id
    )

    duplicate_query = db.query(PayrollDB).filter(
        PayrollDB.employee_type == employee_type,
        PayrollDB.payment_month == data.payment_month
    )

    if employee_type == "staff":
        duplicate_query = duplicate_query.filter(
            PayrollDB.staff_id == employee_id
        )
    else:
        duplicate_query = duplicate_query.filter(
            PayrollDB.lecturer_id == employee_id
        )

    if duplicate_query.first():
        raise HTTPException(
            400,
            "Payroll already exists for this employee and month."
        )

    gross, net = calculate_salary(
        data.basic_salary,
        data.allowances,
        data.bonuses,
        data.deductions
    )

    payroll = PayrollDB(
        employee_type=employee_type,
        staff_id=employee_id if employee_type == "staff" else None,
        lecturer_id=employee_id if employee_type == "lecturer" else None,
        payroll_reference=f"AUM-PAY-{uuid4().hex[:12].upper()}",
        basic_salary=data.basic_salary,
        allowances=data.allowances,
        bonuses=data.bonuses,
        deductions=data.deductions,
        gross_salary=gross,
        net_salary=net,
        payment_month=data.payment_month,
        payment_status="pending"
    )

    try:
        db.add(payroll)
        db.commit()
        db.refresh(payroll)
    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not create payroll record."
        )

    return payroll_response(payroll, employee)


@router.get("/")
def list_payrolls(
    payment_month: str | None = None,
    payment_status: str | None = None,
    staff_id: int | None = None,
    lecturer_id: int | None = None,
    employee_type: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(PayrollDB)

    if payment_month:
        query = query.filter(
            PayrollDB.payment_month == payment_month
        )

    if payment_status:
        query = query.filter(
            PayrollDB.payment_status == payment_status
        )

    if staff_id:
        query = query.filter(
            PayrollDB.staff_id == staff_id
        )

    if lecturer_id:
        query = query.filter(
            PayrollDB.lecturer_id == lecturer_id
        )

    if employee_type:
        query = query.filter(
            PayrollDB.employee_type == employee_type
        )

    records = query.order_by(
        PayrollDB.id.desc()
    ).all()

    return [
        payroll_response(payroll, get_employee(db, payroll))
        for payroll in records
    ]


@router.get("/summary")
def payroll_summary(
    payment_month: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(PayrollDB)

    if payment_month:
        query = query.filter(
            PayrollDB.payment_month == payment_month
        )

    records = query.all()

    total_gross = sum(
        (Decimal(str(p.gross_salary)) for p in records),
        Decimal("0")
    )

    total_net = sum(
        (Decimal(str(p.net_salary)) for p in records),
        Decimal("0")
    )

    paid = [
        p for p in records
        if p.payment_status == "paid"
    ]

    pending = [
        p for p in records
        if p.payment_status == "pending"
    ]

    return {
        "total_payrolls": len(records),
        "paid_payrolls": len(paid),
        "pending_payrolls": len(pending),
        "total_gross_salary": float(total_gross),
        "total_net_salary": float(total_net),
        "total_paid": float(sum(
            (Decimal(str(p.net_salary)) for p in paid),
            Decimal("0")
        )),
        "total_pending": float(sum(
            (Decimal(str(p.net_salary)) for p in pending),
            Decimal("0")
        ))
    }


@router.get("/{payroll_id}")
def get_payroll(
    payroll_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payroll = db.query(PayrollDB).filter(
        PayrollDB.id == payroll_id
    ).first()

    if not payroll:
        raise HTTPException(404, "Payroll not found.")

    return payroll_response(
        payroll,
        get_employee(db, payroll)
    )


@router.put("/{payroll_id}")
def update_payroll(
    payroll_id: int,
    data: PayrollUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payroll = db.query(PayrollDB).filter(
        PayrollDB.id == payroll_id
    ).first()

    if not payroll:
        raise HTTPException(404, "Payroll not found.")

    updates = data.dict(exclude_unset=True)

    if "payment_status" in updates:
        if updates["payment_status"] not in [
            "pending", "paid", "cancelled"
        ]:
            raise HTTPException(
                400,
                "Invalid payment status."
            )

        if (
            updates["payment_status"] == "paid"
            and not updates.get("payment_date")
            and not payroll.payment_date
        ):
            raise HTTPException(
                400,
                "Payment date is required when marking payroll as paid."
            )

    new_month = updates.get(
        "payment_month",
        payroll.payment_month
    )

    if new_month != payroll.payment_month:
        duplicate_query = db.query(PayrollDB).filter(
            PayrollDB.id != payroll.id,
            PayrollDB.employee_type == payroll.employee_type,
            PayrollDB.payment_month == new_month
        )

        if payroll.employee_type == "lecturer":
            duplicate_query = duplicate_query.filter(
                PayrollDB.lecturer_id == payroll.lecturer_id
            )
        else:
            duplicate_query = duplicate_query.filter(
                PayrollDB.staff_id == payroll.staff_id
            )

        if duplicate_query.first():
            raise HTTPException(
                400,
                "Payroll already exists for this employee and month."
            )

    basic = updates.get("basic_salary", payroll.basic_salary)
    allowances = updates.get("allowances", payroll.allowances)
    bonuses = updates.get("bonuses", payroll.bonuses)
    deductions = updates.get("deductions", payroll.deductions)

    gross, net = calculate_salary(
        Decimal(str(basic)),
        Decimal(str(allowances)),
        Decimal(str(bonuses)),
        Decimal(str(deductions))
    )

    payroll.basic_salary = basic
    payroll.allowances = allowances
    payroll.bonuses = bonuses
    payroll.deductions = deductions
    payroll.gross_salary = gross
    payroll.net_salary = net

    for field in [
        "payment_month",
        "payment_date",
        "payment_method",
        "payment_status"
    ]:
        if field in updates:
            setattr(payroll, field, updates[field])

    try:
        db.commit()
        db.refresh(payroll)
    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not update payroll.")

    return payroll_response(
        payroll,
        get_employee(db, payroll)
    )


@router.delete("/{payroll_id}")
def delete_payroll(
    payroll_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payroll = db.query(PayrollDB).filter(
        PayrollDB.id == payroll_id
    ).first()

    if not payroll:
        raise HTTPException(404, "Payroll not found.")

    if payroll.payment_status == "paid":
        raise HTTPException(
            400,
            "Paid payroll records cannot be deleted."
        )

    db.delete(payroll)
    db.commit()

    return {
        "message": "Payroll record deleted successfully."
    }
