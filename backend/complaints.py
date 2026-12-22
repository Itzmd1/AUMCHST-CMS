from datetime import datetime
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.complaint import ComplaintDB


router = APIRouter(
    prefix="/complaints",
    tags=["Complaint Management"]
)


# ==========================================
# SCHEMAS
# ==========================================

class ComplaintCreate(BaseModel):
    submitted_by: str = Field(min_length=2, max_length=150)
    user_type: str = Field(min_length=2, max_length=50)
    subject: str = Field(min_length=3, max_length=200)
    category: str = Field(min_length=2, max_length=100)
    description: str = Field(min_length=5)
    priority: str = "normal"


class ComplaintUpdate(BaseModel):
    status: str | None = None
    priority: str | None = None
    admin_response: str | None = None
    assigned_to: str | None = None


# ==========================================
# RESPONSE FORMAT
# ==========================================

def complaint_response(item):
    return {
        "id": item.id,
        "ticket_number": item.ticket_number,
        "submitted_by": item.submitted_by,
        "user_type": item.user_type,
        "subject": item.subject,
        "category": item.category,
        "description": item.description,
        "priority": item.priority,
        "status": item.status,
        "admin_response": item.admin_response,
        "assigned_to": item.assigned_to,
        "created_at": item.created_at,
        "updated_at": item.updated_at
    }


# ==========================================
# SUBMIT COMPLAINT
# ==========================================

@router.post("/")
def submit_complaint(
    data: ComplaintCreate,
    db: Session = Depends(get_db)
):
    allowed_priorities = ["low", "normal", "high", "urgent"]

    if data.priority.lower() not in allowed_priorities:
        raise HTTPException(
            status_code=400,
            detail="Invalid complaint priority."
        )

    ticket_number = (
        f"AUM-CMP-{datetime.now().year}-"
        f"{uuid4().hex[:8].upper()}"
    )

    complaint = ComplaintDB(
        ticket_number=ticket_number,
        submitted_by=data.submitted_by.strip(),
        user_type=data.user_type.strip(),
        subject=data.subject.strip(),
        category=data.category.strip(),
        description=data.description.strip(),
        priority=data.priority.lower(),
        status="open"
    )

    db.add(complaint)
    db.commit()
    db.refresh(complaint)

    return {
        "message": "Complaint submitted successfully.",
        "complaint": complaint_response(complaint)
    }


# ==========================================
# PUBLIC TICKET TRACKING
# ==========================================

@router.get("/track/{ticket_number}")
def track_complaint(
    ticket_number: str,
    db: Session = Depends(get_db)
):
    complaint = db.query(ComplaintDB).filter(
        ComplaintDB.ticket_number == ticket_number
    ).first()

    if not complaint:
        raise HTTPException(
            status_code=404,
            detail="Complaint ticket not found."
        )

    return {
        "ticket_number": complaint.ticket_number,
        "subject": complaint.subject,
        "category": complaint.category,
        "status": complaint.status,
        "priority": complaint.priority,
        "admin_response": complaint.admin_response,
        "created_at": complaint.created_at
    }


# ==========================================
# ADMIN: LIST COMPLAINTS
# ==========================================

@router.get("/")
def get_complaints(
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(ComplaintDB)

    if status:
        query = query.filter(
            ComplaintDB.status == status.lower()
        )

    if priority:
        query = query.filter(
            ComplaintDB.priority == priority.lower()
        )

    if category:
        query = query.filter(
            ComplaintDB.category == category
        )

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (ComplaintDB.ticket_number.ilike(term))
            | (ComplaintDB.submitted_by.ilike(term))
            | (ComplaintDB.subject.ilike(term))
        )

    complaints = query.order_by(
        ComplaintDB.created_at.desc()
    ).all()

    return [complaint_response(item) for item in complaints]


# ==========================================
# ADMIN: COMPLAINT SUMMARY
# ==========================================

@router.get("/summary")
def complaint_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total = db.query(ComplaintDB).count()

    open_count = db.query(ComplaintDB).filter(
        ComplaintDB.status == "open"
    ).count()

    in_progress = db.query(ComplaintDB).filter(
        ComplaintDB.status == "in_progress"
    ).count()

    resolved = db.query(ComplaintDB).filter(
        ComplaintDB.status == "resolved"
    ).count()

    closed = db.query(ComplaintDB).filter(
        ComplaintDB.status == "closed"
    ).count()

    urgent = db.query(ComplaintDB).filter(
        ComplaintDB.priority == "urgent"
    ).count()

    return {
        "total_complaints": total,
        "open_complaints": open_count,
        "in_progress_complaints": in_progress,
        "resolved_complaints": resolved,
        "closed_complaints": closed,
        "urgent_complaints": urgent
    }


# ==========================================
# ADMIN: GET ONE COMPLAINT
# ==========================================

@router.get("/{complaint_id}")
def get_complaint(
    complaint_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    complaint = db.query(ComplaintDB).filter(
        ComplaintDB.id == complaint_id
    ).first()

    if not complaint:
        raise HTTPException(
            status_code=404,
            detail="Complaint not found."
        )

    return complaint_response(complaint)


# ==========================================
# ADMIN: UPDATE COMPLAINT
# ==========================================

@router.put("/{complaint_id}")
def update_complaint(
    complaint_id: int,
    data: ComplaintUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    complaint = db.query(ComplaintDB).filter(
        ComplaintDB.id == complaint_id
    ).first()

    if not complaint:
        raise HTTPException(
            status_code=404,
            detail="Complaint not found."
        )

    updates = data.dict(exclude_unset=True)

    allowed_statuses = [
        "open",
        "in_progress",
        "resolved",
        "closed"
    ]

    allowed_priorities = [
        "low",
        "normal",
        "high",
        "urgent"
    ]

    if "status" in updates and updates["status"] is not None:
        updates["status"] = updates["status"].lower()

        if updates["status"] not in allowed_statuses:
            raise HTTPException(
                status_code=400,
                detail="Invalid complaint status."
            )

    if "priority" in updates and updates["priority"] is not None:
        updates["priority"] = updates["priority"].lower()

        if updates["priority"] not in allowed_priorities:
            raise HTTPException(
                status_code=400,
                detail="Invalid complaint priority."
            )

    for key, value in updates.items():
        setattr(complaint, key, value)

    db.commit()
    db.refresh(complaint)

    return {
        "message": "Complaint updated successfully.",
        "complaint": complaint_response(complaint)
    }


# ==========================================
# ADMIN: DELETE COMPLAINT
# ==========================================

@router.delete("/{complaint_id}")
def delete_complaint(
    complaint_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    complaint = db.query(ComplaintDB).filter(
        ComplaintDB.id == complaint_id
    ).first()

    if not complaint:
        raise HTTPException(
            status_code=404,
            detail="Complaint not found."
        )

    db.delete(complaint)
    db.commit()

    return {
        "message": "Complaint deleted successfully."
    }
