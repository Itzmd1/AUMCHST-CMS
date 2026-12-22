from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.cms import WebsiteContentDB


router = APIRouter(
    prefix="/cms",
    tags=["Website Content Management"]
)


class ContentCreate(BaseModel):
    section: str = Field(min_length=2, max_length=100)
    title: str = Field(min_length=2, max_length=200)
    content: str | None = None
    image_path: str | None = Field(default=None, max_length=500)
    page: str = Field(min_length=2, max_length=100)
    is_published: bool = False


class ContentUpdate(BaseModel):
    section: str | None = Field(default=None, min_length=2, max_length=100)
    title: str | None = Field(default=None, min_length=2, max_length=200)
    content: str | None = None
    image_path: str | None = Field(default=None, max_length=500)
    page: str | None = Field(default=None, min_length=2, max_length=100)
    is_published: bool | None = None


def content_response(item):
    return {
        "id": item.id,
        "section": item.section,
        "title": item.title,
        "content": item.content,
        "image_path": item.image_path,
        "page": item.page,
        "is_published": item.is_published,
        "created_at": item.created_at,
        "updated_at": item.updated_at
    }


# ==========================================
# PUBLIC WEBSITE CONTENT
# ==========================================

@router.get("/public")
def public_content(
    page: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.is_published.is_(True)
    )

    if page:
        query = query.filter(WebsiteContentDB.page == page)

    items = query.order_by(
        WebsiteContentDB.id.desc()
    ).all()

    return [content_response(item) for item in items]


@router.get("/public/{page}/{section}")
def public_section(
    page: str,
    section: str,
    db: Session = Depends(get_db)
):
    item = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.page == page,
        WebsiteContentDB.section == section,
        WebsiteContentDB.is_published.is_(True)
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Published website content not found."
        )

    return content_response(item)


# ==========================================
# ADMIN CONTENT MANAGEMENT
# ==========================================

@router.post("/")
def create_content(
    data: ContentCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = WebsiteContentDB(**data.dict())

    db.add(item)
    db.commit()
    db.refresh(item)

    return content_response(item)


@router.get("/")
def list_content(
    page: str | None = None,
    published: bool | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(WebsiteContentDB)

    if page:
        query = query.filter(
            WebsiteContentDB.page == page
        )

    if published is not None:
        query = query.filter(
            WebsiteContentDB.is_published == published
        )

    items = query.order_by(
        WebsiteContentDB.id.desc()
    ).all()

    return [content_response(item) for item in items]


@router.get("/{content_id}")
def get_content(
    content_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.id == content_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Website content not found."
        )

    return content_response(item)


@router.put("/{content_id}")
def update_content(
    content_id: int,
    data: ContentUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.id == content_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Website content not found."
        )

    updates = data.dict(exclude_unset=True)

    for field, value in updates.items():
        setattr(item, field, value)

    db.commit()
    db.refresh(item)

    return content_response(item)


@router.patch("/{content_id}/publish")
def publish_content(
    content_id: int,
    published: bool,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.id == content_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Website content not found."
        )

    item.is_published = published

    db.commit()
    db.refresh(item)

    return {
        "message": (
            "Content published successfully."
            if published
            else "Content unpublished successfully."
        ),
        "content": content_response(item)
    }


@router.delete("/{content_id}")
def delete_content(
    content_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(WebsiteContentDB).filter(
        WebsiteContentDB.id == content_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Website content not found."
        )

    db.delete(item)
    db.commit()

    return {
        "message": "Website content deleted successfully."
    }
