from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime
)
from sqlalchemy.sql import func

from backend.database import Base


class NotificationDB(Base):
    __tablename__ = "notifications"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    recipient_email = Column(
        String(255),
        nullable=False,
        index=True
    )

    recipient_name = Column(
        String(150),
        nullable=True
    )

    subject = Column(
        String(255),
        nullable=False
    )

    content = Column(
        Text,
        nullable=True
    )

    notification_type = Column(
        String(100),
        nullable=False,
        index=True
    )

    status = Column(
        String(30),
        nullable=False,
        default="pending",
        index=True
    )

    provider = Column(
        String(50),
        nullable=True
    )

    provider_message_id = Column(
        String(255),
        nullable=True
    )

    error_message = Column(
        Text,
        nullable=True
    )

    related_type = Column(
        String(100),
        nullable=True
    )

    related_id = Column(
        String(100),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    sent_at = Column(
        DateTime(timezone=True),
        nullable=True
    )
