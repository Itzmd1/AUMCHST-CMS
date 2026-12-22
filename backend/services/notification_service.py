from datetime import datetime, timezone

from sqlalchemy.orm import Session

from backend.models.notification import NotificationDB
from backend.services.email_service import send_email


async def create_notification(
    db: Session,
    recipient_email: str,
    subject: str,
    content: str,
    recipient_name: str = None,
    notification_type: str = "general",
    related_type: str = None,
    related_id: str = None
):
    notification = NotificationDB(
        recipient_email=recipient_email,
        recipient_name=recipient_name,
        subject=subject,
        content=content,
        notification_type=notification_type,
        status="pending",
        provider="brevo",
        related_type=related_type,
        related_id=related_id
    )

    db.add(notification)
    db.commit()
    db.refresh(notification)

    notification_id = notification.id

    try:
        result = await send_email(
            recipient_email=recipient_email,
            subject=subject,
            html_content=content,
            recipient_name=recipient_name,
            notification_type=notification_type
        )

        email_sent = result.get("success") is True

        notification.status = "sent" if email_sent else "failed"
        notification.provider = result.get("provider", "brevo")
        notification.provider_message_id = (
            result.get("message_id") if email_sent else None
        )
        notification.error_message = (
            None if email_sent else
            result.get("error") or "Email delivery failed."
        )

        if email_sent:
            notification.sent_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(notification)

    except Exception:
        db.rollback()

        notification = db.query(NotificationDB).filter(
            NotificationDB.id == notification_id
        ).first()

        if notification:
            notification.status = "failed"
            notification.error_message = (
                "Notification processing failed."
            )
            db.commit()
            db.refresh(notification)

    return notification
