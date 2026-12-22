from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.sql import func

from backend.database import Base


class SystemSettingDB(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)

    setting_key = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    setting_value = Column(Text, nullable=True)

    category = Column(
        String(50),
        default="general",
        nullable=False
    )

    description = Column(String(255), nullable=True)

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )
