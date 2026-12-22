from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    Boolean,
    DateTime
)
from sqlalchemy.sql import func
from backend.database import Base


class FeeStructureDB(Base):
    __tablename__ = "fee_structures"

    id = Column(Integer, primary_key=True, index=True)

    programme_id = Column(
        Integer,
        nullable=True,
        index=True
    )

    course_id = Column(
        Integer,
        nullable=True,
        index=True
    )

    fee_name = Column(String(150), nullable=False)

    amount = Column(Numeric(12, 2), nullable=False)

    academic_session = Column(String(30), nullable=False)

    semester = Column(String(30), nullable=True)

    is_active = Column(Boolean, default=True, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now()
    )
