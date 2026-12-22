import secrets
import string
from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.admission_card import AdmissionCardDB
from backend.auth import require_admin
from backend.security import hash_password, verify_password


router = APIRouter(
    prefix="/admission-cards",
    tags=["Admission Scratch Cards"],
)


class GenerateCardsRequest(BaseModel):
    count: int = Field(ge=1, le=500)
    amount: Decimal = Field(gt=0)


class SellCardRequest(BaseModel):
    serial_number: str
    buyer_name: str = Field(min_length=2, max_length=150)
    buyer_email: Optional[str] = None
    buyer_phone: Optional[str] = None
    payment_method: str = Field(min_length=2, max_length=50)


class VerifyCardRequest(BaseModel):
    serial_number: str
    pin: str


def generate_serial():
    return "AUM" + "".join(
        secrets.choice(string.digits) for _ in range(10)
    )


def generate_pin():
    return "".join(
        secrets.choice(string.digits) for _ in range(8)
    )


def generate_receipt_number():
    return "AUM-RCP-" + secrets.token_hex(5).upper()


@router.post("/generate")
def generate_cards(
    data: GenerateCardsRequest,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    created_cards = []

    try:
        for _ in range(data.count):
            serial = generate_serial()
            pin = generate_pin()

            while db.query(AdmissionCardDB).filter_by(
                serial_number=serial
            ).first():
                serial = generate_serial()

            card = AdmissionCardDB(
                serial_number=serial,
                pin_hash=hash_password(pin),
                amount=data.amount,
                sale_status="available",
                usage_status="unused",
            )

            db.add(card)
            created_cards.append({
                "serial_number": serial,
                "pin": pin,
            })

        db.commit()

        return {
            "message": "Admission cards generated successfully.",
            "count": len(created_cards),
            "cards": created_cards,
            "warning": "Save or print these PINs now. They cannot be retrieved later.",
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to generate admission cards.",
        )


@router.post("/sell")
def sell_card(
    data: SellCardRequest,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    card = db.query(AdmissionCardDB).filter_by(
        serial_number=data.serial_number.strip().upper()
    ).with_for_update().first()

    if not card:
        raise HTTPException(status_code=404, detail="Card not found.")

    if card.sale_status != "available":
        raise HTTPException(status_code=400, detail="Card has already been sold.")

    receipt_number = generate_receipt_number()

    card.sale_status = "sold"
    card.receipt_number = receipt_number
    card.sold_to_name = data.buyer_name.strip()
    card.sold_to_email = data.buyer_email
    card.sold_to_phone = data.buyer_phone
    card.payment_method = data.payment_method
    card.sold_at = datetime.utcnow()

    db.commit()
    db.refresh(card)

    return {
        "message": "Card sale recorded successfully.",
        "receipt": {
            "receipt_number": card.receipt_number,
            "serial_number": card.serial_number,
            "buyer_name": card.sold_to_name,
            "amount": str(card.amount),
            "payment_method": card.payment_method,
            "date": card.sold_at.isoformat() if card.sold_at else None,
            "payment_status": "PAID",
            "college": "AUM College of Health Science and Technology",
        },
    }


@router.post("/verify")
def verify_card(
    data: VerifyCardRequest,
    db: Session = Depends(get_db),
):
    card = db.query(AdmissionCardDB).filter_by(
        serial_number=data.serial_number.strip().upper()
    ).first()

    if not card or not verify_password(data.pin, card.pin_hash):
        raise HTTPException(
            status_code=400,
            detail="Invalid serial number or PIN.",
        )

    if card.sale_status != "sold":
        raise HTTPException(
            status_code=400,
            detail="This card has not been sold yet.",
        )

    if card.usage_status != "unused":
        raise HTTPException(
            status_code=400,
            detail="This card has already been used.",
        )

    return {
        "valid": True,
        "message": "Card verified. You may continue your application.",
    }


@router.get("/")
def list_cards(
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    cards = db.query(AdmissionCardDB).order_by(
        AdmissionCardDB.created_at.desc()
    ).all()

    return [
        {
            "id": card.id,
            "serial_number": card.serial_number,
            "amount": str(card.amount),
            "sale_status": card.sale_status,
            "usage_status": card.usage_status,
            "receipt_number": card.receipt_number,
            "sold_to_name": card.sold_to_name,
            "payment_method": card.payment_method,
            "sold_at": card.sold_at.isoformat() if card.sold_at else None,
            "application_number": card.application_number,
        }
        for card in cards
    ]
