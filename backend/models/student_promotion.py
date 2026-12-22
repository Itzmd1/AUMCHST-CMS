from sqlalchemy import (
    Column, Integer, String, DateTime, ForeignKey,
    Text, UniqueConstraint
)
from sqlalchemy.sql import func
from backend.database import Base


class StudentPromotionDB(Base):
    __tablename__ = "student_promotions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    programme_id = Column(Integer, ForeignKey("programmes.id"), nullable=False)
    from_level_id = Column(Integer, ForeignKey("levels.id"), nullable=False)
    to_level_id = Column(Integer, ForeignKey("levels.id"), nullable=False)
    academic_session = Column(String(30), nullable=False, index=True)
    reason = Column(Text, nullable=True)
    promoted_by = Column(String(100), nullable=False)
    promoted_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "academic_session",
            name="uq_student_promotion_session"
        ),
    )
