from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.academic_calendar import AcademicCalendarDB


router = APIRouter(
    prefix="/academic-calendar",
    tags=["Academic Calendar"]
)


# =====================================
# REQUEST SCHEMA
# =====================================

class CalendarEventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = None
    event_type: str = Field(min_length=2, max_length=100)
    start_date: date
    end_date: date
    academic_session: str = Field(min_length=4, max_length=30)
    semester: str | None = None


class CalendarEventUpdate(CalendarEventCreate):
    status: str = "scheduled"


# =====================================
# RESPONSE FORMAT
# =====================================

def event_response(event):
    return {
        "id": event.id,
        "title": event.title,
        "description": event.description,
        "event_type": event.event_type,
        "start_date": event.start_date.isoformat(),
        "end_date": event.end_date.isoformat(),
        "academic_session": event.academic_session,
        "semester": event.semester,
        "status": event.status,
    }


# =====================================
# CREATE EVENT
# =====================================

@router.post("/")
def create_event(
    data: CalendarEventCreate,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    if data.end_date < data.start_date:
        raise HTTPException(
            status_code=400,
            detail="End date cannot be earlier than start date"
        )

    event = AcademicCalendarDB(
        title=data.title.strip(),
        description=data.description,
        event_type=data.event_type.strip(),
        start_date=data.start_date,
        end_date=data.end_date,
        academic_session=data.academic_session.strip(),
        semester=data.semester,
        status="scheduled"
    )

    db.add(event)
    db.commit()
    db.refresh(event)

    return {
        "message": "Academic calendar event created successfully",
        "event": event_response(event)
    }


# =====================================
# GET ALL EVENTS
# =====================================

@router.get("/")
def get_events(
    academic_session: str | None = None,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    query = db.query(AcademicCalendarDB)

    if academic_session:
        query = query.filter(
            AcademicCalendarDB.academic_session == academic_session
        )

    events = query.order_by(
        AcademicCalendarDB.start_date.asc()
    ).all()

    return [event_response(event) for event in events]


# =====================================
# GET SINGLE EVENT
# =====================================

# =====================================
# PUBLIC ACADEMIC CALENDAR
# =====================================

@router.get("/public")
def public_academic_calendar(
    academic_session: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(AcademicCalendarDB).filter(
        AcademicCalendarDB.status != "cancelled"
    )

    if academic_session:
        query = query.filter(
            AcademicCalendarDB.academic_session == academic_session
        )

    events = query.order_by(
        AcademicCalendarDB.start_date.asc()
    ).all()

    return [event_response(event) for event in events]


@router.get("/{event_id}")
def get_event(
    event_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    event = db.query(AcademicCalendarDB).filter(
        AcademicCalendarDB.id == event_id
    ).first()

    if not event:
        raise HTTPException(404, "Calendar event not found")

    return event_response(event)


# =====================================
# UPDATE EVENT
# =====================================

@router.put("/{event_id}")
def update_event(
    event_id: int,
    data: CalendarEventUpdate,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    event = db.query(AcademicCalendarDB).filter(
        AcademicCalendarDB.id == event_id
    ).first()

    if not event:
        raise HTTPException(404, "Calendar event not found")

    if data.end_date < data.start_date:
        raise HTTPException(
            400,
            "End date cannot be earlier than start date"
        )

    allowed_statuses = [
        "scheduled",
        "ongoing",
        "completed",
        "cancelled"
    ]

    if data.status not in allowed_statuses:
        raise HTTPException(400, "Invalid event status")

    event.title = data.title.strip()
    event.description = data.description
    event.event_type = data.event_type.strip()
    event.start_date = data.start_date
    event.end_date = data.end_date
    event.academic_session = data.academic_session.strip()
    event.semester = data.semester
    event.status = data.status

    db.commit()
    db.refresh(event)

    return {
        "message": "Calendar event updated successfully",
        "event": event_response(event)
    }


# =====================================
# DELETE EVENT
# =====================================

@router.delete("/{event_id}")
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin)
):
    event = db.query(AcademicCalendarDB).filter(
        AcademicCalendarDB.id == event_id
    ).first()

    if not event:
        raise HTTPException(404, "Calendar event not found")

    db.delete(event)
    db.commit()

    return {
        "message": "Calendar event deleted successfully",
        "event_id": event_id
    }
