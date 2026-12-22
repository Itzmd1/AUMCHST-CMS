from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func

from backend.database import Base


class HostelDB(Base):
    __tablename__ = "hostels"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    hostel_name = Column(
        String(150),
        nullable=False,
        unique=True
    )

    gender = Column(
        String(20),
        nullable=False
    )

    location = Column(
        String(200),
        nullable=True
    )

    total_rooms = Column(
        Integer,
        default=0
    )

    status = Column(
        String(30),
        default="active"
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class HostelRoomDB(Base):
    __tablename__ = "hostel_rooms"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    hostel_id = Column(
        Integer,
        ForeignKey("hostels.id"),
        nullable=False
    )

    room_number = Column(
        String(30),
        nullable=False
    )

    capacity = Column(
        Integer,
        nullable=False
    )

    occupied_spaces = Column(
        Integer,
        default=0
    )

    status = Column(
        String(30),
        default="available"
    )


class HostelAllocationDB(Base):
    __tablename__ = "hostel_allocations"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    room_id = Column(
        Integer,
        ForeignKey("hostel_rooms.id"),
        nullable=False
    )

    allocation_date = Column(
        Date,
        nullable=False
    )

    checkout_date = Column(
        Date,
        nullable=True
    )

    status = Column(
        String(30),
        default="active"
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
