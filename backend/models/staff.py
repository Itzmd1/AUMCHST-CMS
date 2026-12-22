from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime
)
from sqlalchemy.sql import func

from backend.database import Base


class StaffDB(Base):
    __tablename__ = "staff"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    employee_id = Column(
        String(50),
        unique=True,
        nullable=False,
        index=True
    )

    full_name = Column(
        String(150),
        nullable=False
    )

    email = Column(
        String(150),
        unique=True,
        nullable=False
    )

    phone = Column(
        String(20),
        nullable=False
    )

    gender = Column(
        String(20),
        nullable=True
    )

    department = Column(
        String(150),
        nullable=False
    )

    designation = Column(
        String(150),
        nullable=False
    )

    staff_category = Column(
        String(50),
        nullable=False
    )

    employment_type = Column(
        String(50),
        nullable=False
    )

    employment_date = Column(
        Date,
        nullable=False
    )

    qualification = Column(
        String(200),
        nullable=True
    )

    address = Column(
        String(255),
        nullable=True
    )

    status = Column(
        String(30),
        default="active",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
