from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.hostel import (
    HostelDB,
    HostelRoomDB,
    HostelAllocationDB
)
from backend.models.student import StudentDB


router = APIRouter(
    prefix="/hostel",
    tags=["Hostel Management"]
)


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class HostelCreate(BaseModel):
    hostel_name: str = Field(min_length=2, max_length=150)
    gender: str
    location: str | None = None
    total_rooms: int = Field(default=0, ge=0)


class HostelUpdate(BaseModel):
    hostel_name: str | None = None
    gender: str | None = None
    location: str | None = None
    total_rooms: int | None = Field(default=None, ge=0)
    status: str | None = None


class RoomCreate(BaseModel):
    hostel_id: int
    room_number: str = Field(min_length=1, max_length=30)
    capacity: int = Field(gt=0)


class RoomUpdate(BaseModel):
    room_number: str | None = None
    capacity: int | None = Field(default=None, gt=0)
    status: str | None = None


class AllocationCreate(BaseModel):
    student_id: int
    room_id: int
    allocation_date: date


# ==========================================
# RESPONSE HELPERS
# ==========================================

def hostel_response(hostel):
    return {
        "id": hostel.id,
        "hostel_name": hostel.hostel_name,
        "gender": hostel.gender,
        "location": hostel.location,
        "total_rooms": hostel.total_rooms,
        "status": hostel.status,
        "created_at": hostel.created_at
    }


def room_response(room, db):
    hostel = db.query(HostelDB).filter(
        HostelDB.id == room.hostel_id
    ).first()

    return {
        "id": room.id,
        "hostel_id": room.hostel_id,
        "hostel_name": hostel.hostel_name if hostel else "---",
        "room_number": room.room_number,
        "capacity": room.capacity,
        "occupied_spaces": room.occupied_spaces,
        "available_spaces": max(
            room.capacity - room.occupied_spaces, 0
        ),
        "status": room.status
    }


def allocation_response(allocation, db):
    student = db.query(StudentDB).filter(
        StudentDB.id == allocation.student_id
    ).first()

    room = db.query(HostelRoomDB).filter(
        HostelRoomDB.id == allocation.room_id
    ).first()

    hostel = None

    if room:
        hostel = db.query(HostelDB).filter(
            HostelDB.id == room.hostel_id
        ).first()

    return {
        "id": allocation.id,
        "student_id": allocation.student_id,
        "student_name": student.full_name if student else "---",
        "registration_number": (
            student.registration_number if student else "---"
        ),
        "room_id": allocation.room_id,
        "room_number": room.room_number if room else "---",
        "hostel_name": hostel.hostel_name if hostel else "---",
        "allocation_date": allocation.allocation_date,
        "checkout_date": allocation.checkout_date,
        "status": allocation.status
    }


# ==========================================
# HOSTEL MANAGEMENT
# ==========================================

@router.post("/hostels")
def create_hostel(
    data: HostelCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    existing = db.query(HostelDB).filter(
        HostelDB.hostel_name == data.hostel_name
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Hostel name already exists"
        )

    hostel = HostelDB(**data.dict())

    db.add(hostel)
    db.commit()
    db.refresh(hostel)

    return {
        "message": "Hostel registered successfully",
        "hostel": hostel_response(hostel)
    }


@router.get("/hostels")
def get_hostels(
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(HostelDB)

    if status:
        query = query.filter(HostelDB.status == status)

    hostels = query.order_by(HostelDB.hostel_name).all()

    return [hostel_response(item) for item in hostels]


@router.get("/hostels/{hostel_id}")
def get_hostel(
    hostel_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    hostel = db.query(HostelDB).filter(
        HostelDB.id == hostel_id
    ).first()

    if not hostel:
        raise HTTPException(404, "Hostel not found")

    return hostel_response(hostel)


@router.put("/hostels/{hostel_id}")
def update_hostel(
    hostel_id: int,
    data: HostelUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    hostel = db.query(HostelDB).filter(
        HostelDB.id == hostel_id
    ).first()

    if not hostel:
        raise HTTPException(404, "Hostel not found")

    updates = data.dict(exclude_unset=True)

    if updates.get("status") not in (
        None, "active", "inactive", "maintenance"
    ):
        raise HTTPException(400, "Invalid hostel status")

    if "hostel_name" in updates and updates["hostel_name"]:
        duplicate = db.query(HostelDB).filter(
            HostelDB.hostel_name == updates["hostel_name"],
            HostelDB.id != hostel_id
        ).first()

        if duplicate:
            raise HTTPException(400, "Hostel name already exists")

    for field, value in updates.items():
        setattr(hostel, field, value)

    db.commit()
    db.refresh(hostel)

    return {
        "message": "Hostel updated successfully",
        "hostel": hostel_response(hostel)
    }


@router.delete("/hostels/{hostel_id}")
def delete_hostel(
    hostel_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    hostel = db.query(HostelDB).filter(
        HostelDB.id == hostel_id
    ).first()

    if not hostel:
        raise HTTPException(404, "Hostel not found")

    rooms = db.query(HostelRoomDB).filter(
        HostelRoomDB.hostel_id == hostel_id
    ).count()

    if rooms:
        raise HTTPException(
            400,
            "Remove or manage hostel rooms before deleting this hostel"
        )

    db.delete(hostel)
    db.commit()

    return {"message": "Hostel deleted successfully"}


# ==========================================
# ROOM MANAGEMENT
# ==========================================

@router.post("/rooms")
def create_room(
    data: RoomCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    hostel = db.query(HostelDB).filter(
        HostelDB.id == data.hostel_id
    ).first()

    if not hostel:
        raise HTTPException(404, "Hostel not found")

    if hostel.status != "active":
        raise HTTPException(400, "Hostel is not active")

    existing = db.query(HostelRoomDB).filter(
        HostelRoomDB.hostel_id == data.hostel_id,
        HostelRoomDB.room_number == data.room_number
    ).first()

    if existing:
        raise HTTPException(
            400,
            "Room number already exists in this hostel"
        )

    room = HostelRoomDB(
        hostel_id=data.hostel_id,
        room_number=data.room_number,
        capacity=data.capacity,
        occupied_spaces=0,
        status="available"
    )

    db.add(room)
    db.commit()
    db.refresh(room)

    return {
        "message": "Room registered successfully",
        "room": room_response(room, db)
    }


@router.get("/rooms")
def get_rooms(
    hostel_id: int | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(HostelRoomDB)

    if hostel_id:
        query = query.filter(
            HostelRoomDB.hostel_id == hostel_id
        )

    rooms = query.order_by(
        HostelRoomDB.room_number
    ).all()

    return [room_response(room, db) for room in rooms]


@router.put("/rooms/{room_id}")
def update_room(
    room_id: int,
    data: RoomUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    room = db.query(HostelRoomDB).filter(
        HostelRoomDB.id == room_id
    ).first()

    if not room:
        raise HTTPException(404, "Room not found")

    updates = data.dict(exclude_unset=True)

    if "capacity" in updates:
        if updates["capacity"] < room.occupied_spaces:
            raise HTTPException(
                400,
                "Capacity cannot be less than occupied spaces"
            )

    if updates.get("status") not in (
        None, "available", "full", "maintenance"
    ):
        raise HTTPException(400, "Invalid room status")

    for field, value in updates.items():
        setattr(room, field, value)

    if room.occupied_spaces >= room.capacity:
        room.status = "full"
    elif room.status == "full":
        room.status = "available"

    db.commit()
    db.refresh(room)

    return {
        "message": "Room updated successfully",
        "room": room_response(room, db)
    }


@router.delete("/rooms/{room_id}")
def delete_room(
    room_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    room = db.query(HostelRoomDB).filter(
        HostelRoomDB.id == room_id
    ).first()

    if not room:
        raise HTTPException(404, "Room not found")

    allocations = db.query(HostelAllocationDB).filter(
        HostelAllocationDB.room_id == room_id
    ).count()

    if allocations:
        raise HTTPException(
            400,
            "This room has allocation records and cannot be deleted"
        )

    db.delete(room)
    db.commit()

    return {"message": "Room deleted successfully"}


# ==========================================
# STUDENT ROOM ALLOCATION
# ==========================================

@router.post("/allocations")
def allocate_student(
    data: AllocationCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id
    ).first()

    if not student:
        raise HTTPException(404, "Student not found")

    room = db.query(HostelRoomDB).filter(
        HostelRoomDB.id == data.room_id
    ).first()

    if not room:
        raise HTTPException(404, "Room not found")

    hostel = db.query(HostelDB).filter(
        HostelDB.id == room.hostel_id
    ).first()

    if not hostel or hostel.status != "active":
        raise HTTPException(400, "Hostel is not available")

    if room.status == "maintenance":
        raise HTTPException(400, "Room is under maintenance")

    if room.occupied_spaces >= room.capacity:
        raise HTTPException(400, "Room is full")

    existing = db.query(HostelAllocationDB).filter(
        HostelAllocationDB.student_id == data.student_id,
        HostelAllocationDB.status == "active"
    ).first()

    if existing:
        raise HTTPException(
            400,
            "Student already has an active hostel allocation"
        )

    student_gender = (getattr(student, "gender", "") or "").strip().lower()
    hostel_gender = (hostel.gender or "").strip().lower()

    if student_gender and hostel_gender:
        if student_gender != hostel_gender:
            raise HTTPException(
                400,
                "Student gender does not match hostel gender"
            )

    allocation = HostelAllocationDB(
        student_id=data.student_id,
        room_id=data.room_id,
        allocation_date=data.allocation_date,
        status="active"
    )

    room.occupied_spaces += 1

    if room.occupied_spaces >= room.capacity:
        room.status = "full"
    else:
        room.status = "available"

    db.add(allocation)
    db.commit()
    db.refresh(allocation)

    return {
        "message": "Student allocated successfully",
        "allocation": allocation_response(allocation, db)
    }


@router.get("/allocations")
def get_allocations(
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(HostelAllocationDB)

    if status:
        query = query.filter(
            HostelAllocationDB.status == status
        )

    allocations = query.order_by(
        HostelAllocationDB.allocation_date.desc()
    ).all()

    return [
        allocation_response(item, db)
        for item in allocations
    ]


@router.get("/allocations/student/{student_id}")
def get_student_allocation(
    student_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    allocations = db.query(HostelAllocationDB).filter(
        HostelAllocationDB.student_id == student_id
    ).order_by(
        HostelAllocationDB.allocation_date.desc()
    ).all()

    return [
        allocation_response(item, db)
        for item in allocations
    ]


@router.post("/allocations/{allocation_id}/checkout")
def checkout_student(
    allocation_id: int,
    checkout_date: date,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    allocation = db.query(HostelAllocationDB).filter(
        HostelAllocationDB.id == allocation_id
    ).first()

    if not allocation:
        raise HTTPException(404, "Allocation not found")

    if allocation.status != "active":
        raise HTTPException(
            400,
            "This allocation is not active"
        )

    room = db.query(HostelRoomDB).filter(
        HostelRoomDB.id == allocation.room_id
    ).first()

    if checkout_date < allocation.allocation_date:
        raise HTTPException(
            400,
            "Checkout date cannot be before allocation date"
        )

    allocation.checkout_date = checkout_date
    allocation.status = "checked_out"

    if room:
        room.occupied_spaces = max(
            room.occupied_spaces - 1, 0
        )

        if room.status != "maintenance":
            room.status = (
                "full"
                if room.occupied_spaces >= room.capacity
                else "available"
            )

    db.commit()
    db.refresh(allocation)

    return {
        "message": "Student checked out successfully",
        "allocation": allocation_response(allocation, db)
    }


# ==========================================
# HOSTEL SUMMARY
# ==========================================

@router.get("/summary")
def hostel_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total_hostels = db.query(HostelDB).count()

    active_hostels = db.query(HostelDB).filter(
        HostelDB.status == "active"
    ).count()

    total_rooms = db.query(HostelRoomDB).count()

    total_capacity = sum(
        (room.capacity or 0)
        for room in db.query(HostelRoomDB).all()
    )

    occupied_spaces = sum(
        (room.occupied_spaces or 0)
        for room in db.query(HostelRoomDB).all()
    )

    active_allocations = db.query(
        HostelAllocationDB
    ).filter(
        HostelAllocationDB.status == "active"
    ).count()

    return {
        "total_hostels": total_hostels,
        "active_hostels": active_hostels,
        "total_rooms": total_rooms,
        "total_capacity": total_capacity,
        "occupied_spaces": occupied_spaces,
        "available_spaces": max(
            total_capacity - occupied_spaces, 0
        ),
        "active_allocations": active_allocations
    }
