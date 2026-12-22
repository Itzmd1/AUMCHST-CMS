from html import escape

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.student import StudentDB
from backend.models.admission import AdmissionDB
from backend.models.notification import NotificationDB
from backend.models.department import DepartmentDB
from backend.models.course import CourseDB
from backend.services.notification_service import create_notification


router = APIRouter(
    prefix="/communications",
    tags=["Communication Management"]
)


class MessageCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=255)
    message: str = Field(min_length=2, max_length=10000)
    notification_type: str = "general"


def prepare_html(message: str):
    safe_message = escape(message.strip())
    return (
        '<div style="font-family:Arial,sans-serif;'
        'line-height:1.6;">'
        f'<p>{safe_message.replace(chr(10), "<br>")}</p>'
        '<p>AUM College of Health Science and Technology</p>'
        '<p>Knowledge is the Key of Life.</p>'
        '</div>'
    )


def notification_response(item):
    return {
        "id": item.id,
        "recipient_email": item.recipient_email,
        "recipient_name": item.recipient_name,
        "subject": item.subject,
        "content": item.content,
        "notification_type": item.notification_type,
        "status": item.status,
        "provider": item.provider,
        "provider_message_id": item.provider_message_id,
        "error_message": item.error_message,
        "related_type": item.related_type,
        "related_id": item.related_id,
        "created_at": item.created_at,
        "sent_at": item.sent_at
    }


def create_broadcast_results(total):
    return {
        "total": total,
        "processed": 0,
        "sent": 0,
        "failed": 0,
        "pending": 0
    }


async def send_to_students(
    students,
    data,
    db,
    related_type="student"
):
    results = create_broadcast_results(len(students))
    html_content = prepare_html(data.message)

    for student in students:
        notification = await create_notification(
            db=db,
            recipient_email=student.email,
            recipient_name=student.full_name,
            subject=data.subject,
            content=html_content,
            notification_type=data.notification_type,
            related_type=related_type,
            related_id=str(student.id)
        )

        results["processed"] += 1

        if notification.status in results:
            results[notification.status] += 1

    return results


@router.post("/student/{registration_number:path}")
async def message_student(
    registration_number: str,
    data: MessageCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.registration_number == registration_number,
        StudentDB.is_active == True
    ).first()

    if not student:
        raise HTTPException(
            status_code=404,
            detail="Active student not found."
        )

    notification = await create_notification(
        db=db,
        recipient_email=student.email,
        recipient_name=student.full_name,
        subject=data.subject,
        content=prepare_html(data.message),
        notification_type=data.notification_type,
        related_type="student",
        related_id=str(student.id)
    )

    return {
        "message": "Student notification processed.",
        "notification": notification_response(notification)
    }


@router.post("/applicant/{application_number}")
async def message_applicant(
    application_number: str,
    data: MessageCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    applicant = db.query(AdmissionDB).filter(
        AdmissionDB.application_number == application_number
    ).first()

    if not applicant:
        raise HTTPException(
            status_code=404,
            detail="Applicant not found."
        )

    notification = await create_notification(
        db=db,
        recipient_email=applicant.email,
        recipient_name=applicant.full_name,
        subject=data.subject,
        content=prepare_html(data.message),
        notification_type=data.notification_type,
        related_type="admission",
        related_id=applicant.application_number
    )

    return {
        "message": "Applicant notification processed.",
        "notification": notification_response(notification)
    }


@router.post("/broadcast/students")
async def broadcast_students(
    data: MessageCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    students = db.query(StudentDB).filter(
        StudentDB.is_active == True
    ).all()

    if not students:
        raise HTTPException(
            status_code=404,
            detail="No active students found."
        )

    results = await send_to_students(
        students=students,
        data=data,
        db=db
    )

    return {
        "message": "Student broadcast processing completed.",
        "results": results
    }


@router.post("/broadcast/department/{department_id}")
async def broadcast_department(
    department_id: int,
    data: MessageCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    department = db.query(DepartmentDB).filter(
        DepartmentDB.id == department_id,
        DepartmentDB.is_active == 1
    ).first()

    if not department:
        raise HTTPException(
            status_code=404,
            detail="Active department not found."
        )

    students = db.query(StudentDB).join(
        CourseDB,
        StudentDB.course == CourseDB.course_name
    ).filter(
        CourseDB.department_id == department_id,
        CourseDB.is_active == 1,
        StudentDB.is_active == True
    ).distinct().all()

    if not students:
        raise HTTPException(
            status_code=404,
            detail="No active students found in this department."
        )

    results = await send_to_students(
        students=students,
        data=data,
        db=db
    )

    return {
        "message": "Department broadcast processing completed.",
        "department": {
            "id": department.id,
            "name": department.name
        },
        "results": results
    }


@router.get("/departments")
def get_communication_departments(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    departments = db.query(DepartmentDB).filter(
        DepartmentDB.is_active == 1
    ).order_by(DepartmentDB.name.asc()).all()

    return [
        {
            "id": department.id,
            "name": department.name,
            "department_code": department.department_code
        }
        for department in departments
    ]


@router.get("/history")
def get_notification_history(
    status: str | None = Query(default=None),
    notification_type: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(NotificationDB)

    if status:
        query = query.filter(
            NotificationDB.status == status.lower()
        )

    if notification_type:
        query = query.filter(
            NotificationDB.notification_type == notification_type
        )

    total = query.count()

    notifications = query.order_by(
        NotificationDB.created_at.desc()
    ).offset(offset).limit(limit).all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "notifications": [
            notification_response(item)
            for item in notifications
        ]
    }
