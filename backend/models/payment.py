from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func
from backend.database import Base


class PaymentDB(Base):
    __tablename__ = "payments"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False,
        index=True
    )

    payment_reference = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    payment_type = Column(
        String(100),
        nullable=False
    )

    amount = Column(
        Numeric(12, 2),
        nullable=False
    )

    payment_method = Column(
        String(50),
        nullable=False
    )

    academic_session = Column(
        String(30),
        nullable=False
    )

    semester = Column(
        String(30),
        nullable=True
    )

    payment_status = Column(
        String(30),
        default="pending",
        nullable=False
    )

    transaction_id = Column(
        String(150),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now()
    )
