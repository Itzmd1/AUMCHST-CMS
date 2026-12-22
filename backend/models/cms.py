from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime
from sqlalchemy.sql import func
from backend.database import Base


class WebsiteContentDB(Base):
    __tablename__ = "website_contents"

    id = Column(Integer, primary_key=True, index=True)

    section = Column(String(100), nullable=False)

    title = Column(String(200), nullable=False)

    content = Column(Text, nullable=True)

    image_path = Column(String(500), nullable=True)

    page = Column(String(100), nullable=False)

    is_published = Column(Boolean, default=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())

    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
