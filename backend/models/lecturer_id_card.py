from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey,
)
from sqlalchemy.sql import func

from backend.database import Base


class LecturerIDCardDB(Base):
    __tablename__ = "lecturer_id_cards"

    id = Column(Integer, primary_key=True, index=True)

    lecturer_id = Column(
        Integer,
        ForeignKey("lecturers.id"),
        unique=True,
        nullable=False,
        index=True,
    )

    card_number = Column(
        String(50),
        unique=True,
        nullable=False,
        index=True,
    )

    passport_url = Column(String(255), nullable=True)

    issue_date = Column(Date, nullable=False)
    expiry_date = Column(Date, nullable=False)

    status = Column(
        String(30),
        default="active",
        nullable=False,
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
    )
