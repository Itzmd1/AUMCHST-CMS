from decimal import Decimal
from datetime import datetime
import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database import get_db
from backend.auth import require_admin
from backend.models.fee_structure import FeeStructureDB
from backend.models.payment import PaymentDB
from backend.models.student import StudentDB
from backend.models.programme import ProgrammeDB
from backend.models.course import CourseDB


router = APIRouter(
    prefix="/fees",
    tags=["Fee Management"]
)


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class FeeCreate(BaseModel):
    fee_name: str = Field(min_length=2, max_length=150)
    amount: Decimal = Field(gt=0)
    academic_session: str = Field(min_length=4, max_length=30)
    programme_id: int | None = None
    course_id: int | None = None
    semester: str | None = None


class FeeUpdate(BaseModel):
    fee_name: str | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    academic_session: str | None = None
    programme_id: int | None = None
    course_id: int | None = None
    semester: str | None = None
    is_active: bool | None = None


class PaymentCreate(BaseModel):
    student_id: int
    payment_type: str = Field(min_length=2, max_length=100)
    amount: Decimal = Field(gt=0)
    payment_method: str = Field(min_length=2, max_length=50)
    academic_session: str = Field(min_length=4, max_length=30)
    semester: str | None = None
    transaction_id: str | None = None


# ==========================================
# HELPERS
# ==========================================

def money(value):
    return float(Decimal(str(value or 0)).quantize(Decimal("0.01")))


def serialize_fee(fee):
    return {
        "id": fee.id,
        "fee_name": fee.fee_name,
        "amount": money(fee.amount),
        "academic_session": fee.academic_session,
        "programme_id": fee.programme_id,
        "course_id": fee.course_id,
        "semester": fee.semester,
        "is_active": fee.is_active,
        "created_at": fee.created_at
    }


def serialize_payment(payment):
    return {
        "id": payment.id,
        "student_id": payment.student_id,
        "payment_reference": payment.payment_reference,
        "payment_type": payment.payment_type,
        "amount": money(payment.amount),
        "payment_method": payment.payment_method,
        "academic_session": payment.academic_session,
        "semester": payment.semester,
        "payment_status": payment.payment_status,
        "transaction_id": payment.transaction_id,
        "created_at": payment.created_at
    }


def get_student_or_404(db, student_id):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    return student


def calculate_student_fees(db, student, academic_session):
    course = db.query(CourseDB).filter(
        func.lower(CourseDB.course_name)
        == student.course.strip().lower()
    ).first()

    fees_query = db.query(FeeStructureDB).filter(
        FeeStructureDB.academic_session == academic_session,
        FeeStructureDB.is_active == True
    )

    if course:
        fees_query = fees_query.filter(
            FeeStructureDB.course_id == course.id
        )
    else:
        fees_query = fees_query.filter(
            FeeStructureDB.course_id.is_(None)
        )

    fees = fees_query.all()

    total_fees = sum(
        (Decimal(str(fee.amount)) for fee in fees),
        Decimal("0.00")
    )

    payments = db.query(PaymentDB).filter(
        PaymentDB.student_id == student.id,
        PaymentDB.academic_session == academic_session
    ).order_by(PaymentDB.id.desc()).all()

    verified_payments = [
        payment for payment in payments
        if payment.payment_status == "verified"
    ]

    total_paid = sum(
        (Decimal(str(payment.amount)) for payment in verified_payments),
        Decimal("0.00")
    )

    balance = total_fees - total_paid

    return {
        "student": student,
        "course": course,
        "fees": fees,
        "payments": payments,
        "total_fees": money(total_fees),
        "total_paid": money(total_paid),
        "balance": money(balance)
    }


# ==========================================
# FEE STRUCTURE
# ==========================================

@router.post("/admin/create")
def create_fee(
    data: FeeCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    if data.programme_id is None and data.course_id is None:
        raise HTTPException(
            status_code=400,
            detail="Select a programme or course"
        )

    if data.programme_id is not None:
        programme = db.query(ProgrammeDB).filter(
            ProgrammeDB.id == data.programme_id
        ).first()

        if not programme:
            raise HTTPException(
                status_code=404,
                detail="Programme not found"
            )

    if data.course_id is not None:
        course = db.query(CourseDB).filter(
            CourseDB.id == data.course_id
        ).first()

        if not course:
            raise HTTPException(
                status_code=404,
                detail="Course not found"
            )

    fee = FeeStructureDB(
        fee_name=data.fee_name.strip(),
        amount=data.amount,
        academic_session=data.academic_session.strip(),
        programme_id=data.programme_id,
        course_id=data.course_id,
        semester=data.semester
    )

    db.add(fee)
    db.commit()
    db.refresh(fee)

    return {
        "message": "Fee created successfully",
        "fee": serialize_fee(fee)
    }


@router.get("/admin/all")
def get_all_fees(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    fees = db.query(FeeStructureDB).order_by(
        FeeStructureDB.id.desc()
    ).all()

    return [
        serialize_fee(fee)
        for fee in fees
    ]


@router.put("/admin/{fee_id}")
def update_fee(
    fee_id: int,
    data: FeeUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    fee = db.query(FeeStructureDB).filter(
        FeeStructureDB.id == fee_id
    ).first()

    if not fee:
        raise HTTPException(
            status_code=404,
            detail="Fee not found"
        )

    changes = data.dict(exclude_unset=True)

    if "programme_id" in changes and changes["programme_id"]:
        if not db.query(ProgrammeDB).filter(
            ProgrammeDB.id == changes["programme_id"]
        ).first():
            raise HTTPException(404, "Programme not found")

    if "course_id" in changes and changes["course_id"]:
        if not db.query(CourseDB).filter(
            CourseDB.id == changes["course_id"]
        ).first():
            raise HTTPException(404, "Course not found")

    for key, value in changes.items():
        if isinstance(value, str):
            value = value.strip()

        setattr(fee, key, value)

    db.commit()
    db.refresh(fee)

    return {
        "message": "Fee updated successfully",
        "fee": serialize_fee(fee)
    }


# ==========================================
# STUDENT SEARCH
# ==========================================

@router.get("/admin/student/search/{registration_number:path}")
def search_student(
    registration_number: str,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.registration_number == registration_number.strip()
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found"
        )

    return {
        "student_id": student.id,
        "registration_number": student.registration_number,
        "full_name": student.full_name,
        "email": student.email,
        "phone": student.phone,
        "course": student.course,
        "photo_url": student.photo_url
    }


# ==========================================
# RECORD PAYMENT
# ==========================================

@router.post("/admin/payment/record")
def record_payment(
    data: PaymentCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    get_student_or_404(db, data.student_id)

    payment = PaymentDB(
        student_id=data.student_id,
        payment_reference="AUM-PAY-" + secrets.token_hex(6).upper(),
        payment_type=data.payment_type.strip(),
        amount=data.amount,
        payment_method=data.payment_method.strip(),
        academic_session=data.academic_session.strip(),
        semester=data.semester,
        payment_status="pending",
        transaction_id=data.transaction_id
    )

    db.add(payment)
    db.commit()
    db.refresh(payment)

    return {
        "message": "Payment recorded and awaiting verification",
        "payment": serialize_payment(payment)
    }


# ==========================================
# VERIFY PAYMENT
# ==========================================

@router.put("/admin/payment/{payment_id}/verify")
def verify_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payment = db.query(PaymentDB).filter(
        PaymentDB.id == payment_id
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Payment not found"
        )

    if payment.payment_status == "verified":
        raise HTTPException(
            status_code=400,
            detail="Payment already verified"
        )

    payment.payment_status = "verified"

    db.commit()
    db.refresh(payment)

    return {
        "message": "Payment verified successfully",
        "payment": serialize_payment(payment)
    }


# ==========================================
# STUDENT FEE SUMMARY
# ==========================================

@router.get("/admin/student/{student_id}/summary")
def student_fee_summary(
    student_id: int,
    academic_session: str,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = get_student_or_404(db, student_id)

    summary = calculate_student_fees(
        db,
        student,
        academic_session
    )

    return {
        "student_id": student.id,
        "registration_number": student.registration_number,
        "student_name": student.full_name,
        "course": student.course,
        "academic_session": academic_session,
        "total_fees": summary["total_fees"],
        "total_paid": summary["total_paid"],
        "balance": summary["balance"],
        "payments": [
            serialize_payment(payment)
            for payment in summary["payments"]
        ]
    }


# ==========================================
# PAYMENT RECEIPT
# ==========================================

@router.get("/admin/payment/receipt/{payment_reference}")
def payment_receipt(
    payment_reference: str,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payment = db.query(PaymentDB).filter(
        PaymentDB.payment_reference == payment_reference
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Payment receipt not found"
        )

    if payment.payment_status != "verified":
        raise HTTPException(
            status_code=400,
            detail="Payment is not verified yet"
        )

    student = get_student_or_404(db, payment.student_id)

    return {
        "college": "AUM College of Health Science and Technology",
        "motto": "Knowledge is the Key of Life.",
        "receipt_title": "OFFICIAL PAYMENT RECEIPT",
        "student_name": student.full_name,
        "registration_number": student.registration_number,
        "course": student.course,
        "payment_reference": payment.payment_reference,
        "payment_type": payment.payment_type,
        "amount": money(payment.amount),
        "payment_method": payment.payment_method,
        "academic_session": payment.academic_session,
        "semester": payment.semester,
        "payment_date": payment.created_at,
        "payment_status": payment.payment_status
    }


# ==========================================
# PAYMENT HISTORY
# ==========================================

@router.get("/admin/payments/all")
def get_all_payments(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    payments = db.query(PaymentDB).order_by(
        PaymentDB.id.desc()
    ).all()

    results = []

    for payment in payments:
        student = db.query(StudentDB).filter(
            StudentDB.id == payment.student_id
        ).first()

        results.append({
            **serialize_payment(payment),
            "student_name": student.full_name if student else "Unknown",
            "registration_number": (
                student.registration_number if student else None
            )
        })

    return results


# ==========================================
# FINANCIAL REPORT
# ==========================================

@router.get("/admin/reports/summary")
def financial_report(
    academic_session: str,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    fees = db.query(FeeStructureDB).filter(
        FeeStructureDB.academic_session == academic_session,
        FeeStructureDB.is_active == True
    ).all()

    payments = db.query(PaymentDB).filter(
        PaymentDB.academic_session == academic_session
    ).all()

    total_expected = sum(
        (Decimal(str(fee.amount)) for fee in fees),
        Decimal("0.00")
    )

    verified = [
        payment for payment in payments
        if payment.payment_status == "verified"
    ]

    pending = [
        payment for payment in payments
        if payment.payment_status == "pending"
    ]

    total_collected = sum(
        (Decimal(str(payment.amount)) for payment in verified),
        Decimal("0.00")
    )

    total_pending = sum(
        (Decimal(str(payment.amount)) for payment in pending),
        Decimal("0.00")
    )

    return {
        "academic_session": academic_session,
        "total_fee_structures": len(fees),
        "total_expected": money(total_expected),
        "total_collected": money(total_collected),
        "total_pending": money(total_pending),
        "verified_transactions": len(verified),
        "pending_transactions": len(pending)
    }


# ==========================================
# STUDENT SELF-SERVICE FEE PORTAL
# ==========================================

from backend.student_portal import get_current_student


@router.get("/student/my-summary")
def my_student_fee_summary(
    academic_session: str,
    db: Session = Depends(get_db),
    student: StudentDB = Depends(get_current_student)
):
    course = db.query(CourseDB).filter(
        func.lower(CourseDB.course_name)
        == student.course.strip().lower()
    ).first()

    fees = []

    if course:
        fees = db.query(FeeStructureDB).filter(
            FeeStructureDB.course_id == course.id,
            FeeStructureDB.academic_session == academic_session,
            FeeStructureDB.is_active == True
        ).order_by(FeeStructureDB.id.asc()).all()

    payments = db.query(PaymentDB).filter(
        PaymentDB.student_id == student.id,
        PaymentDB.academic_session == academic_session
    ).order_by(PaymentDB.id.desc()).all()

    total_fees = sum(
        (Decimal(str(fee.amount)) for fee in fees),
        Decimal("0.00")
    )

    total_paid = sum(
        (
            Decimal(str(payment.amount))
            for payment in payments
            if payment.payment_status == "verified"
        ),
        Decimal("0.00")
    )

    balance = total_fees - total_paid

    return {
        "student_name": student.full_name,
        "registration_number": student.registration_number,
        "course": student.course,
        "academic_session": academic_session,
        "total_fees": money(total_fees),
        "total_paid": money(total_paid),
        "balance": money(balance),
        "fee_items": [
            serialize_fee(fee)
            for fee in fees
        ],
        "payments": [
            serialize_payment(payment)
            for payment in payments
        ]
    }


@router.get("/student/payment/receipt/{payment_reference}")
def my_student_payment_receipt(
    payment_reference: str,
    db: Session = Depends(get_db),
    student: StudentDB = Depends(get_current_student)
):
    payment = db.query(PaymentDB).filter(
        PaymentDB.payment_reference == payment_reference,
        PaymentDB.student_id == student.id
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Payment receipt not found"
        )

    if payment.payment_status != "verified":
        raise HTTPException(
            status_code=400,
            detail="Payment is not verified yet"
        )

    return {
        "college": "AUM College of Health Science and Technology",
        "motto": "Knowledge is the Key of Life.",
        "receipt_title": "OFFICIAL PAYMENT RECEIPT",
        "student_name": student.full_name,
        "registration_number": student.registration_number,
        "course": student.course,
        "payment_reference": payment.payment_reference,
        "payment_type": payment.payment_type,
        "amount": money(payment.amount),
        "payment_method": payment.payment_method,
        "academic_session": payment.academic_session,
        "semester": payment.semester,
        "payment_date": payment.created_at,
        "payment_status": payment.payment_status
    }
