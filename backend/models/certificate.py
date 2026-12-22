from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func

from backend.database import Base


class CertificateDB(Base):
    __tablename__ = "certificates"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False,
        index=True
    )

    certificate_number = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    qualification = Column(String(150), nullable=False)

    course_name = Column(String(150), nullable=False)

    graduation_year = Column(String(20), nullable=False)

    issue_date = Column(Date, nullable=False)

    certificate_status = Column(
        String(30),
        default="pending",
        nullable=False
    )

    verification_code = Column(
        String(100),
        unique=True,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
