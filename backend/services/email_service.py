import os
import logging
import httpx

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


async def send_email(
    recipient_email: str,
    subject: str,
    html_content: str,
    recipient_name: str = None,
    notification_type: str = "general"
):
    api_key = os.getenv("BREVO_API_KEY")
    sender_email = os.getenv("AUM_EMAIL_SENDER")
    sender_name = os.getenv(
        "AUM_EMAIL_SENDER_NAME",
        "AUM College of Health Science and Technology"
    )

    if not api_key or not sender_email:
        logger.warning(
            "Email delivery is disabled: provider configuration is missing."
        )
        return {
            "success": False,
            "status": "failed",
            "provider": "brevo",
            "message_id": None,
            "error": "Email provider is not configured."
        }

    payload = {
        "sender": {
            "name": sender_name,
            "email": sender_email
        },
        "to": [
            {
                "email": recipient_email,
                **(
                    {"name": recipient_name}
                    if recipient_name else {}
                )
            }
        ],
        "subject": subject,
        "htmlContent": html_content,
        "tags": [notification_type]
    }

    headers = {
        "accept": "application/json",
        "api-key": api_key,
        "content-type": "application/json"
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                BREVO_API_URL,
                json=payload,
                headers=headers
            )

        if response.is_success:
            result = response.json()
            return {
                "success": True,
                "status": "sent",
                "provider": "brevo",
                "message_id": result.get("messageId"),
                "error": None
            }

        logger.error(
            "Email provider rejected the request with status %s.",
            response.status_code
        )

        return {
            "success": False,
            "status": "failed",
            "provider": "brevo",
            "message_id": None,
            "error": f"Email provider returned HTTP {response.status_code}."
        }

    except httpx.TimeoutException:
        logger.error("Email delivery timed out.")
        return {
            "success": False,
            "status": "failed",
            "provider": "brevo",
            "message_id": None,
            "error": "Email delivery timed out."
        }

    except httpx.HTTPError:
        logger.exception("Email delivery request failed.")
        return {
            "success": False,
            "status": "failed",
            "provider": "brevo",
            "message_id": None,
            "error": "Email delivery request failed."
        }
