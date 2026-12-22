from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey,
    Numeric
)
from sqlalchemy.sql import func

from backend.database import Base


class VehicleDB(Base):
    __tablename__ = "vehicles"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    vehicle_number = Column(
        String(50),
        unique=True,
        nullable=False
    )

    registration_number = Column(
        String(50),
        unique=True,
        nullable=False
    )

    vehicle_type = Column(
        String(100),
        nullable=False
    )

    brand = Column(String(100))
    model = Column(String(100))
    capacity = Column(Integer, nullable=False)

    driver_name = Column(String(150))
    driver_phone = Column(String(20))

    status = Column(
        String(30),
        default="active",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class TransportRouteDB(Base):
    __tablename__ = "transport_routes"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    route_name = Column(
        String(150),
        nullable=False
    )

    departure_location = Column(
        String(200),
        nullable=False
    )

    destination = Column(
        String(200),
        nullable=False
    )

    transport_fee = Column(
        Numeric(12, 2),
        nullable=False
    )

    status = Column(
        String(30),
        default="active"
    )


class StudentTransportDB(Base):
    __tablename__ = "student_transport"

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

    route_id = Column(
        Integer,
        ForeignKey("transport_routes.id"),
        nullable=False
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=True
    )

    academic_session = Column(
        String(30),
        nullable=False
    )

    status = Column(
        String(30),
        default="active"
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
