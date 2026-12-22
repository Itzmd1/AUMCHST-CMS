from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.sql import func
from backend.database import Base


class DocumentDB(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)

    document_number = Column(String(100), unique=True, nullable=False)

    title = Column(String(200), nullable=False)

    document_type = Column(String(100), nullable=False)

    file_path = Column(String(500), nullable=False)

    uploaded_by = Column(String(150), nullable=False)

    owner_type = Column(String(50), nullable=True)

    owner_id = Column(Integer, nullable=True)

    academic_session = Column(String(30), nullable=True)
    semester = Column(String(30), nullable=True)

    status = Column(String(30), default="active")

    created_at = Column(DateTime(timezone=True), server_default=func.now())
