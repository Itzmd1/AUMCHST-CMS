from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.system_setting import SystemSettingDB


router = APIRouter(
    prefix="/configuration",
    tags=["System Configuration"],
)


DEFAULT_SETTINGS = {
    "college_name": {
        "value": "AUM College of Health Science and Technology",
        "category": "college",
        "description": "Official college name",
    },
    "motto": {
        "value": "Knowledge is the Key of Life.",
        "category": "college",
        "description": "College motto",
    },
    "tagline": {
        "value": "Better Health, Brighter Future",
        "category": "college",
        "description": "College tagline",
    },
    "college_address": {
        "value": "Naibawa Quartz, near Yanlomo Police Outpost, Naibawa, Zaria Road, Kano State",
        "category": "college",
        "description": "Official college address",
    },
    "college_email": {
        "value": "Abubakaruba129@gmail.com",
        "category": "college",
        "description": "Official college contact email",
    },
    "academic_session": {
        "value": "",
        "category": "academic",
        "description": "Current academic session",
    },
    "semester": {
        "value": "",
        "category": "academic",
        "description": "Current semester",
    },
    "admission_status": {
        "value": "open",
        "category": "admissions",
        "description": "Admission application status",
    },
    "admission_card_price": {
        "value": "0",
        "category": "admissions",
        "description": "Default admission scratch card price",
    },
}


class SettingUpdate(BaseModel):
    setting_value: str = Field(max_length=2000)


@router.get("/")
def get_configuration(
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    saved = {
        item.setting_key: item
        for item in db.query(SystemSettingDB).all()
    }

    result = []

    for key, default in DEFAULT_SETTINGS.items():
        item = saved.get(key)

        result.append({
            "setting_key": key,
            "setting_value": (
                item.setting_value if item else default["value"]
            ),
            "category": item.category if item else default["category"],
            "description": (
                item.description if item else default["description"]
            ),
            "updated_at": (
                item.updated_at.isoformat()
                if item and item.updated_at else None
            ),
        })

    for key, item in saved.items():
        if key not in DEFAULT_SETTINGS:
            result.append({
                "setting_key": key,
                "setting_value": item.setting_value,
                "category": item.category,
                "description": item.description,
                "updated_at": (
                    item.updated_at.isoformat()
                    if item.updated_at else None
                ),
            })

    return {
        "college": "AUM College of Health Science and Technology",
        "settings": result,
    }


@router.put("/{setting_key}")
def update_configuration(
    setting_key: str,
    data: SettingUpdate,
    db: Session = Depends(get_db),
    admin: dict = Depends(require_admin),
):
    if setting_key not in DEFAULT_SETTINGS:
        raise HTTPException(
            status_code=404,
            detail="Unknown configuration setting.",
        )

    item = db.query(SystemSettingDB).filter_by(
        setting_key=setting_key
    ).first()

    if item:
        item.setting_value = data.setting_value
    else:
        default = DEFAULT_SETTINGS[setting_key]

        item = SystemSettingDB(
            setting_key=setting_key,
            setting_value=data.setting_value,
            category=default["category"],
            description=default["description"],
        )
        db.add(item)

    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to save configuration.",
        )

    return {
        "message": "Configuration updated successfully.",
        "setting_key": item.setting_key,
        "setting_value": item.setting_value,
    }
