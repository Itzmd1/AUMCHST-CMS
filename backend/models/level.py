from sqlalchemy import (
    Column,
    Integer,
    String,
    ForeignKey,
    UniqueConstraint
)
from sqlalchemy.orm import relationship

from backend.database import Base


class LevelDB(Base):
    __tablename__ = "levels"

    id = Column(Integer, primary_key=True, index=True)

    level_code = Column(String(30), nullable=False)

    level_name = Column(String(100), nullable=False)

    programme_id = Column(
        Integer,
        ForeignKey("programmes.id"),
        nullable=False,
        index=True
    )

    display_order = Column(Integer, default=1, nullable=False)

    is_active = Column(Integer, default=1, nullable=False)

    programme = relationship("ProgrammeDB")

    __table_args__ = (
        UniqueConstraint(
            "programme_id",
            "level_code",
            name="uq_programme_level_code"
        ),
        UniqueConstraint(
            "programme_id",
            "level_name",
            name="uq_programme_level_name"
        ),
    )
