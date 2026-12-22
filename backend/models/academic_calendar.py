from sqlalchemy import Column, Integer, String, Date, DateTime, Text
from sqlalchemy.sql import func
from backend.database import Base


class AcademicCalendarDB(Base):
    __tablename__ = "academic_calendar"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(200), nullable=False)

    description = Column(Text, nullable=True)

    event_type = Column(String(100), nullable=False)

    start_date = Column(Date, nullable=False)

    end_date = Column(Date, nullable=False)

    academic_session = Column(String(30), nullable=False)

    semester = Column(String(30), nullable=True)

    status = Column(String(30), default="scheduled")

    created_at = Column(DateTime(timezone=True), server_default=func.now())
