from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime
)
from sqlalchemy.sql import func

from backend.database import Base


class ComplaintDB(Base):
    __tablename__ = "complaints"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    ticket_number = Column(
        String(100),
        unique=True,
        nullable=False,
        index=True
    )

    submitted_by = Column(
        String(150),
        nullable=False
    )

    user_type = Column(
        String(50),
        nullable=False
    )

    subject = Column(
        String(200),
        nullable=False
    )

    category = Column(
        String(100),
        nullable=False
    )

    description = Column(
        Text,
        nullable=False
    )

    priority = Column(
        String(30),
        default="normal"
    )

    status = Column(
        String(30),
        default="open"
    )

    admin_response = Column(
        Text,
        nullable=True
    )

    assigned_to = Column(
        String(150),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now()
    )
