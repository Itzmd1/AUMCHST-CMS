from sqlalchemy import Column, Integer, String, DateTime, Text
from datetime import datetime

from backend.database import Base


class AdmissionDB(Base):
    __tablename__ = "admissions"

    id = Column(Integer, primary_key=True, index=True)

    application_number = Column(
        String,
        unique=True,
        index=True,
        nullable=False
    )

    admission_number = Column(
        String,
        unique=True,
        index=True,
        nullable=True
    )

    full_name = Column(String, nullable=False)

    date_of_birth = Column(String, nullable=False)

    gender = Column(String, nullable=False)

    nationality = Column(String(100), nullable=False, default="Nigerian")
    state_of_origin = Column(String(100), nullable=True)

    email = Column(String, nullable=False, index=True)

    phone = Column(String, nullable=False)

    address = Column(String, nullable=False)

    course = Column(String, nullable=False)


    # ACADEMIC QUALIFICATION DETAILS
    exam_type = Column(String(30), nullable=True)
    exam_number = Column(String(100), nullable=True)
    exam_year = Column(String(10), nullable=True)
    ssce_results = Column(Text, nullable=True)
    credit_count = Column(Integer, nullable=True)

    jss_school = Column(String(200), nullable=True)
    jss_completion_year = Column(String(10), nullable=True)
    jss_results = Column(Text, nullable=True)

    bho_completed = Column(String(10), nullable=True)
    requested_entry_level = Column(String(30), nullable=True)

    photo_url = Column(String, nullable=True)

    password_hash = Column(String, nullable=True)

    status = Column(
        String,
        default="Pending",
        nullable=False
    )

    created_at = Column(
        DateTime,
        default=datetime.utcnow
    )
