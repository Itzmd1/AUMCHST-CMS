from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    DateTime,
    ForeignKey,
)
from sqlalchemy.sql import func

from backend.database import Base


class AdmissionCardDB(Base):
    __tablename__ = "admission_scratch_cards"

    id = Column(Integer, primary_key=True, index=True)

    serial_number = Column(String(40), unique=True, nullable=False, index=True)
    pin_hash = Column(String(255), nullable=False)

    amount = Column(Numeric(10, 2), nullable=False)

    sale_status = Column(String(20), default="available", nullable=False)
    usage_status = Column(String(20), default="unused", nullable=False)

    receipt_number = Column(String(50), unique=True, nullable=True)

    sold_to_name = Column(String(150), nullable=True)
    sold_to_email = Column(String(150), nullable=True)
    sold_to_phone = Column(String(30), nullable=True)

    payment_method = Column(String(50), nullable=True)
    sold_at = Column(DateTime(timezone=True), nullable=True)

    application_number = Column(
        String(50),
        unique=True,
        nullable=True,
    )

    used_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
