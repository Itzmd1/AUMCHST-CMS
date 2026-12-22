from sqlalchemy import Column, Integer, String, ForeignKey
from backend.database import Base


class LecturerDB(Base):
    __tablename__ = "lecturers"

    id = Column(Integer, primary_key=True, index=True)
    lecturer_id = Column(String(40), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    phone = Column(String(30), nullable=False)
    qualification = Column(String(150), nullable=False)

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False
    )

    specialization = Column(String(150), nullable=False)
    is_active = Column(Integer, default=1, nullable=False)
    password_hash = Column(String(255), nullable=True)
