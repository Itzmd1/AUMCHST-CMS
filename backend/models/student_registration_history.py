from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    ForeignKey,
    DateTime,
    Text
)

from backend.database import Base


class StudentRegistrationHistoryDB(Base):
    __tablename__ = "student_registration_history"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False,
        index=True
    )

    old_registration_number = Column(String, nullable=True)
    new_registration_number = Column(String, nullable=True)

    old_programme_id = Column(Integer, nullable=True)
    new_programme_id = Column(Integer, nullable=True)

    old_level_id = Column(Integer, nullable=True)
    new_level_id = Column(Integer, nullable=True)

    changed_by = Column(String(100), nullable=True)
    reason = Column(Text, nullable=True)

    created_at = Column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )
