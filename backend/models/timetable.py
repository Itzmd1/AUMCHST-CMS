from sqlalchemy import (
    Column,
    Integer,
    String,
    Time,
    ForeignKey,
    DateTime
)
from sqlalchemy.sql import func

from backend.database import Base


class TimetableDB(Base):
    __tablename__ = "timetables"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    course_id = Column(
        Integer,
        ForeignKey("courses.id"),
        nullable=False
    )

    lecturer_id = Column(
        Integer,
        ForeignKey("lecturers.id"),
        nullable=False
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False
    )

    academic_session = Column(
        String(30),
        nullable=False
    )

    semester = Column(
        String(30),
        nullable=False
    )

    day_of_week = Column(
        String(20),
        nullable=False
    )

    start_time = Column(
        Time,
        nullable=False
    )

    end_time = Column(
        Time,
        nullable=False
    )

    classroom = Column(
        String(100),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
