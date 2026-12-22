
from sqlalchemy import Column, Integer, String, Text, ForeignKey
from sqlalchemy.orm import relationship

from backend.database import Base


class ProgrammeDB(Base):
    __tablename__ = "programmes"

    id = Column(Integer, primary_key=True, index=True)

    programme_code = Column(
        String(30),
        unique=True,
        index=True,
        nullable=False
    )

    programme_name = Column(
        String(150),
        nullable=False
    )

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False
    )

    duration = Column(
        String(100),
        nullable=False
    )

    description = Column(
        Text,
        nullable=True
    )

    is_active = Column(
        Integer,
        default=1,
        nullable=False
    )

    department = relationship("DepartmentDB")

