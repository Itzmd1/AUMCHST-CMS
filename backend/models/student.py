from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    Date
)
from sqlalchemy.orm import relationship

from backend.database import Base


class StudentDB(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)

    registration_number = Column(
        String,
        unique=True,
        index=True,
        nullable=True
    )

    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=False)
    date_of_birth = Column(Date, nullable=True)
    gender = Column(String(20), nullable=True)

    nationality = Column(String(100), nullable=True)
    state_of_origin = Column(String(100), nullable=True)

    course = Column(String, nullable=False)

    programme_id = Column(
        Integer,
        ForeignKey("programmes.id"),
        nullable=True,
        index=True
    )

    level_id = Column(
        Integer,
        ForeignKey("levels.id"),
        nullable=True,
        index=True
    )

    photo_url = Column(String, nullable=True)

    is_active = Column(Boolean, default=True, nullable=False)
    password_hash = Column(String, nullable=True)

    programme = relationship("ProgrammeDB")
    level = relationship("LevelDB")
