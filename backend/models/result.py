from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from backend.database import Base

class ResultDB(Base):
    __tablename__ = "results"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)

    academic_session = Column(String(30), nullable=False)
    semester = Column(String(30), nullable=False)

    examination_score = Column(Float, nullable=False)
    ca_score = Column(Float, nullable=False)
    total_score = Column(Float, nullable=False)

    grade = Column(String(5), nullable=False)
    remark = Column(String(50), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "course_id",
            "academic_session",
            "semester",
            name="uq_student_course_session_semester"
        ),
    )
