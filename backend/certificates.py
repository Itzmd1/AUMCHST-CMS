from datetime import date
from uuid import uuid4
import secrets

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.certificate import CertificateDB
from backend.models.student import StudentDB


router = APIRouter(
    prefix="/certificates",
    tags=["Certificate Management"]
)


# ==========================================
# SCHEMAS
# ==========================================

class CertificateCreate(BaseModel):
    student_id: int
    qualification: str = Field(..., min_length=2, max_length=150)
    course_name: str = Field(..., min_length=2, max_length=150)
    graduation_year: str = Field(..., min_length=4, max_length=20)
    issue_date: date


class CertificateStatusUpdate(BaseModel):
    certificate_status: str


# ==========================================
# HELPER
# ==========================================

def certificate_data(certificate, db):
    student = db.query(StudentDB).filter(
        StudentDB.id == certificate.student_id
    ).first()

    return {
        "id": certificate.id,
        "student_id": certificate.student_id,
        "student_name": student.full_name if student else None,
        "registration_number": (
            student.registration_number if student else None
        ),
        "certificate_number": certificate.certificate_number,
        "qualification": certificate.qualification,
        "course_name": certificate.course_name,
        "graduation_year": certificate.graduation_year,
        "issue_date": certificate.issue_date,
        "certificate_status": certificate.certificate_status,
        "verification_code": certificate.verification_code,
        "created_at": certificate.created_at
    }


# ==========================================
# CREATE CERTIFICATE
# ==========================================

@router.post("/")
def create_certificate(
    data: CertificateCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found."
        )

    year = data.graduation_year.strip()

    certificate = CertificateDB(
        student_id=data.student_id,
        certificate_number=f"AUMCHST/CERT/{year}/{uuid4().hex[:8].upper()}",
        qualification=data.qualification.strip(),
        course_name=data.course_name.strip(),
        graduation_year=year,
        issue_date=data.issue_date,
        certificate_status="pending",
        verification_code=secrets.token_urlsafe(24)
    )

    db.add(certificate)
    db.commit()
    db.refresh(certificate)

    return {
        "message": "Certificate record created successfully.",
        "certificate": certificate_data(certificate, db)
    }


# ==========================================
# GET ALL CERTIFICATES
# ==========================================

@router.get("/")
def get_certificates(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    certificates = db.query(CertificateDB).order_by(
        CertificateDB.created_at.desc()
    ).all()

    return [
        certificate_data(item, db)
        for item in certificates
    ]


# ==========================================
# GET SINGLE CERTIFICATE
# ==========================================

@router.get("/{certificate_id}")
def get_certificate(
    certificate_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    certificate = db.query(CertificateDB).filter(
        CertificateDB.id == certificate_id
    ).first()

    if not certificate:
        raise HTTPException(
            status_code=404,
            detail="Certificate not found."
        )

    return certificate_data(certificate, db)


# ==========================================
# CERTIFICATES BY STUDENT
# ==========================================

@router.get("/student/{student_id}")
def get_student_certificates(
    student_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Student not found."
        )

    certificates = db.query(CertificateDB).filter(
        CertificateDB.student_id == student_id
    ).order_by(CertificateDB.created_at.desc()).all()

    return [
        certificate_data(item, db)
        for item in certificates
    ]


# ==========================================
# UPDATE CERTIFICATE STATUS
# ==========================================

@router.patch("/{certificate_id}/status")
def update_certificate_status(
    certificate_id: int,
    data: CertificateStatusUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    allowed_statuses = ["pending", "issued", "revoked"]

    status = data.certificate_status.strip().lower()

    if status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Status must be pending, issued or revoked."
        )

    certificate = db.query(CertificateDB).filter(
        CertificateDB.id == certificate_id
    ).first()

    if not certificate:
        raise HTTPException(
            status_code=404,
            detail="Certificate not found."
        )

    certificate.certificate_status = status

    db.commit()
    db.refresh(certificate)

    return {
        "message": "Certificate status updated successfully.",
        "certificate": certificate_data(certificate, db)
    }


# ==========================================
# DELETE CERTIFICATE RECORD
# ==========================================

@router.delete("/{certificate_id}")
def delete_certificate(
    certificate_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    certificate = db.query(CertificateDB).filter(
        CertificateDB.id == certificate_id
    ).first()

    if not certificate:
        raise HTTPException(
            status_code=404,
            detail="Certificate not found."
        )

    db.delete(certificate)
    db.commit()

    return {
        "message": "Certificate record deleted successfully."
    }


# ==========================================
# PUBLIC CERTIFICATE VERIFICATION
# ==========================================

@router.get("/verify/{verification_code}")
def verify_certificate(
    verification_code: str,
    db: Session = Depends(get_db)
):
    certificate = db.query(CertificateDB).filter(
        CertificateDB.verification_code == verification_code
    ).first()

    if not certificate:
        return {
            "valid": False,
            "message": "Certificate not found."
        }

    if certificate.certificate_status != "issued":
        return {
            "valid": False,
            "message": "Certificate is not currently valid.",
            "certificate_status": certificate.certificate_status
        }

    student = db.query(StudentDB).filter(
        StudentDB.id == certificate.student_id
    ).first()

    return {
        "valid": True,
        "message": "This certificate is authentic.",
        "certificate_number": certificate.certificate_number,
        "student_name": student.full_name if student else None,
        "qualification": certificate.qualification,
        "course_name": certificate.course_name,
        "graduation_year": certificate.graduation_year,
        "issue_date": certificate.issue_date
    }
