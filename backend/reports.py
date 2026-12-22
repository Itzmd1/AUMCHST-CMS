from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database import get_db
from backend.auth import require_admin

from backend.models.student import StudentDB
from backend.models.payment import PaymentDB
from backend.models.fee_structure import FeeStructureDB
from backend.models.attendance import AttendanceDB
from backend.models.result import ResultDB
from backend.models.course import CourseDB


router = APIRouter(
    prefix="/reports",
    tags=["Reports Management"]
)


def session_filter(query, model, academic_session):
    if academic_session:
        query = query.filter(
            model.academic_session == academic_session
        )
    return query


# ==========================================
# GENERAL REPORT SUMMARY
# ==========================================

@router.get("/summary")
def report_summary(
    academic_session: str = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    students = db.query(StudentDB).filter(
        StudentDB.is_active == True
    ).count()

    payments = session_filter(
        db.query(PaymentDB),
        PaymentDB,
        academic_session
    )

    verified = payments.filter(
        PaymentDB.payment_status == "verified"
    )

    pending = payments.filter(
        PaymentDB.payment_status == "pending"
    )

    total_paid = verified.with_entities(
        func.coalesce(func.sum(PaymentDB.amount), 0)
    ).scalar()

    total_pending = pending.with_entities(
        func.coalesce(func.sum(PaymentDB.amount), 0)
    ).scalar()

    attendance = session_filter(
        db.query(AttendanceDB),
        AttendanceDB,
        academic_session
    )

    attendance_total = attendance.count()

    results = session_filter(
        db.query(ResultDB),
        ResultDB,
        academic_session
    )

    result_count = results.count()

    average_score = results.with_entities(
        func.avg(ResultDB.total_score)
    ).scalar()

    return {
        "total_active_students": students,
        "verified_payments": float(total_paid or 0),
        "pending_payments": float(total_pending or 0),
        "attendance_records": attendance_total,
        "examination_records": result_count,
        "average_score": round(float(average_score or 0), 2)
    }


# ==========================================
# STUDENT REPORT
# ==========================================

@router.get("/students")
def student_report(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    students = db.query(StudentDB).order_by(
        StudentDB.id.desc()
    ).all()

    return {
        "total_students": len(students),
        "students": [
            {
                "id": student.id,
                "registration_number": student.registration_number,
                "full_name": student.full_name,
                "email": student.email,
                "phone": student.phone,
                "gender": student.gender,
                "course": student.course,
                "is_active": student.is_active
            }
            for student in students
        ]
    }


# ==========================================
# FINANCIAL REPORT
# ==========================================

@router.get("/finance")
def financial_report(
    academic_session: str = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    fees = db.query(FeeStructureDB).filter(
        FeeStructureDB.is_active == True
    )

    if academic_session:
        fees = fees.filter(
            FeeStructureDB.academic_session == academic_session
        )

    payments = session_filter(
        db.query(PaymentDB),
        PaymentDB,
        academic_session
    )

    verified = payments.filter(
        PaymentDB.payment_status == "verified"
    )

    pending = payments.filter(
        PaymentDB.payment_status == "pending"
    )

    rejected = payments.filter(
        PaymentDB.payment_status == "rejected"
    )

    total_fees = fees.with_entities(
        func.coalesce(func.sum(FeeStructureDB.amount), 0)
    ).scalar()

    total_paid = verified.with_entities(
        func.coalesce(func.sum(PaymentDB.amount), 0)
    ).scalar()

    total_pending = pending.with_entities(
        func.coalesce(func.sum(PaymentDB.amount), 0)
    ).scalar()

    total_rejected = rejected.with_entities(
        func.coalesce(func.sum(PaymentDB.amount), 0)
    ).scalar()

    records = payments.order_by(
        PaymentDB.id.desc()
    ).all()

    return {
        "academic_session": academic_session or "All Sessions",
        "total_fee_structure": float(total_fees or 0),
        "verified_amount": float(total_paid or 0),
        "pending_amount": float(total_pending or 0),
        "rejected_amount": float(total_rejected or 0),
        "verified_transactions": verified.count(),
        "pending_transactions": pending.count(),
        "rejected_transactions": rejected.count(),
        "payments": [
            {
                "id": payment.id,
                "student_id": payment.student_id,
                "payment_reference": payment.payment_reference,
                "payment_type": payment.payment_type,
                "amount": float(payment.amount),
                "payment_method": payment.payment_method,
                "academic_session": payment.academic_session,
                "semester": payment.semester,
                "payment_status": payment.payment_status,
                "created_at": payment.created_at
            }
            for payment in records
        ]
    }


# ==========================================
# ATTENDANCE REPORT
# ==========================================

@router.get("/attendance")
def attendance_report(
    academic_session: str = None,
    semester: str = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(AttendanceDB)

    if academic_session:
        query = query.filter(
            AttendanceDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            AttendanceDB.semester == semester
        )

    records = query.order_by(
        AttendanceDB.attendance_date.desc()
    ).all()

    total = len(records)

    present = sum(
        1 for record in records
        if record.status.lower() == "present"
    )

    absent = sum(
        1 for record in records
        if record.status.lower() == "absent"
    )

    late = sum(
        1 for record in records
        if record.status.lower() == "late"
    )

    return {
        "total_records": total,
        "present": present,
        "absent": absent,
        "late": late,
        "attendance_percentage": round(
            (present / total * 100) if total else 0,
            2
        ),
        "records": [
            {
                "id": record.id,
                "student_id": record.student_id,
                "course_id": record.course_id,
                "academic_session": record.academic_session,
                "semester": record.semester,
                "attendance_date": record.attendance_date,
                "status": record.status,
                "remarks": record.remarks
            }
            for record in records
        ]
    }


# ==========================================
# EXAMINATION AND RESULTS REPORT
# ==========================================

@router.get("/examinations")
def examination_report(
    academic_session: str = None,
    semester: str = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(ResultDB)

    if academic_session:
        query = query.filter(
            ResultDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            ResultDB.semester == semester
        )

    records = query.order_by(
        ResultDB.id.desc()
    ).all()

    total = len(records)

    passed = sum(
        1 for result in records
        if result.grade in ["A", "B", "C", "D"]
    )

    failed = sum(
        1 for result in records
        if result.grade == "F"
    )

    average = (
        sum(result.total_score for result in records) / total
        if total else 0
    )

    return {
        "total_results": total,
        "passed": passed,
        "failed": failed,
        "average_score": round(float(average), 2),
        "results": [
            {
                "id": result.id,
                "student_id": result.student_id,
                "course_id": result.course_id,
                "academic_session": result.academic_session,
                "semester": result.semester,
                "ca_score": result.ca_score,
                "examination_score": result.examination_score,
                "total_score": result.total_score,
                "grade": result.grade,
                "remark": result.remark
            }
            for result in records
        ]
    }
