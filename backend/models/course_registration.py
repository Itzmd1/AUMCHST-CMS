from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from backend.database import Base


class CourseRegistrationDB(Base):
    __tablename__ = "course_registrations"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False)

    academic_session = Column(String(20), nullable=False)
    semester = Column(String(30), nullable=False)

    status = Column(String(20), default="registered", nullable=False)

    registered_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "course_id",
            "academic_session",
            "semester",
            name="uq_student_course_session_semester"
        ),
    )
