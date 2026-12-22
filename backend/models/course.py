from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    ForeignKey
)
from sqlalchemy.orm import relationship

from backend.database import Base


class CourseDB(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)

    course_code = Column(
        String(30),
        unique=True,
        index=True,
        nullable=False
    )

    course_name = Column(String(150), nullable=False)

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=False
    )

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

    duration = Column(String(100), nullable=False)

    description = Column(Text, nullable=True)

    is_active = Column(Integer, default=1, nullable=False)

    department = relationship("DepartmentDB")
    programme = relationship("ProgrammeDB")
    level = relationship("LevelDB")
