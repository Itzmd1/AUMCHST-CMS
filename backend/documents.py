from pathlib import Path
from uuid import uuid4
from datetime import datetime

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
    Query
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin, get_current_user
from backend.models.document import DocumentDB
from backend.models.course import CourseDB
from backend.models.course_registration import CourseRegistrationDB
from backend.models.timetable import TimetableDB


router = APIRouter(
    prefix="/documents",
    tags=["Document Management"]
)


# ==========================================
# CONFIGURATION
# ==========================================

UPLOAD_DIR = Path("uploads/documents").resolve()
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".jpg",
    ".jpeg",
    ".png"
}

MAX_FILE_SIZE = 10 * 1024 * 1024


# ==========================================
# SHARED HELPERS
# ==========================================

def document_response(item):
    return {
        "id": item.id,
        "document_number": item.document_number,
        "title": item.title,
        "document_type": item.document_type,
        "file_path": item.file_path,
        "uploaded_by": item.uploaded_by,
        "owner_type": item.owner_type,
        "owner_id": item.owner_id,
        "academic_session": item.academic_session,
        "semester": item.semester,
        "status": item.status,
        "created_at": item.created_at,
        "download_url": f"/documents/download/{item.id}"
    }


def validate_document_path(document):
    file_path = Path(document.file_path).resolve()

    if not file_path.is_relative_to(UPLOAD_DIR):
        raise HTTPException(
            status_code=403,
            detail="Invalid document file path."
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Document file is missing."
        )

    return file_path


def lecturer_has_course_access(
    db,
    lecturer_id,
    course_id,
    academic_session,
    semester
):
    return db.query(TimetableDB).filter(
        TimetableDB.lecturer_id == lecturer_id,
        TimetableDB.course_id == course_id,
        TimetableDB.academic_session == academic_session,
        TimetableDB.semester == semester
    ).first() is not None


def student_has_course_access(
    db,
    student_id,
    course_id,
    academic_session,
    semester
):
    return db.query(CourseRegistrationDB).filter(
        CourseRegistrationDB.student_id == student_id,
        CourseRegistrationDB.course_id == course_id,
        CourseRegistrationDB.academic_session == academic_session,
        CourseRegistrationDB.semester == semester,
        CourseRegistrationDB.status == "registered"
    ).first() is not None


def can_access_course_material(db, current, document):
    role = current.get("role")

    if role == "admin":
        return True

    if role == "student":
        return student_has_course_access(
            db,
            current["id"],
            document.owner_id,
            document.academic_session,
            document.semester
        )

    if role == "lecturer":
        return lecturer_has_course_access(
            db,
            current["id"],
            document.owner_id,
            document.academic_session,
            document.semester
        )

    return False


# ==========================================
# UPLOAD DOCUMENT
# ==========================================

@router.post("/upload")
async def upload_document(
    title: str = Form(...),
    document_type: str = Form(...),
    uploaded_by: str = Form(...),
    owner_type: str | None = Form(default=None),
    owner_id: int | None = Form(default=None),
    academic_session: str | None = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    if not title.strip() or not document_type.strip():
        raise HTTPException(
            status_code=400,
            detail="Title and document type are required."
        )

    if not uploaded_by.strip():
        raise HTTPException(
            status_code=400,
            detail="Uploader name is required."
        )

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="File type is not allowed."
        )

    document_number = (
        f"AUM-DOC-{datetime.now().year}-"
        f"{uuid4().hex[:8].upper()}"
    )

    destination = UPLOAD_DIR / f"{uuid4().hex}{extension}"
    file_size = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Maximum file size is 10 MB."
                    )

                output.write(chunk)

        if file_size == 0:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        document = DocumentDB(
            document_number=document_number,
            title=title.strip(),
            document_type=document_type.strip(),
            file_path=str(destination),
            uploaded_by=uploaded_by.strip(),
            owner_type=owner_type.strip() if owner_type else None,
            owner_id=owner_id,
            academic_session=academic_session,
            status="active"
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        return {
            "message": "Document uploaded successfully.",
            "document": document_response(document)
        }

    except Exception:
        if destination.exists():
            destination.unlink()

        db.rollback()
        raise

    finally:
        await file.close()


# ==========================================
# LIST DOCUMENTS
# ==========================================

@router.get("/")
def get_documents(
    search: str | None = Query(default=None),
    document_type: str | None = Query(default=None),
    owner_type: str | None = Query(default=None),
    owner_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(DocumentDB)

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (DocumentDB.title.ilike(term))
            | (DocumentDB.document_number.ilike(term))
            | (DocumentDB.uploaded_by.ilike(term))
        )

    if document_type:
        query = query.filter(
            DocumentDB.document_type == document_type
        )

    if owner_type:
        query = query.filter(
            DocumentDB.owner_type == owner_type
        )

    if owner_id is not None:
        query = query.filter(
            DocumentDB.owner_id == owner_id
        )

    if status:
        query = query.filter(
            DocumentDB.status == status
        )

    documents = query.order_by(
        DocumentDB.created_at.desc()
    ).all()

    return [
        document_response(item)
        for item in documents
    ]


# ==========================================
# DOCUMENT SUMMARY
# ==========================================

@router.get("/summary")
def document_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total = db.query(DocumentDB).count()

    active = db.query(DocumentDB).filter(
        DocumentDB.status == "active"
    ).count()

    archived = db.query(DocumentDB).filter(
        DocumentDB.status == "archived"
    ).count()

    return {
        "total_documents": total,
        "active_documents": active,
        "archived_documents": archived
    }


# ==========================================
# DOWNLOAD DOCUMENT
# ==========================================

@router.get("/download/{document_id}")
def download_document(
    document_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    file_path = validate_document_path(document)

    return FileResponse(
        path=str(file_path),
        filename=f"{document.document_number}{file_path.suffix}"
    )


# ==========================================
# COURSE MATERIALS UPLOAD
# ==========================================

@router.post("/course-materials/upload")
async def upload_course_material(
    course_id: int = Form(...),
    academic_session: str = Form(...),
    semester: str = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    role = current.get("role")

    if role not in ["admin", "lecturer"]:
        raise HTTPException(
            status_code=403,
            detail="Access denied."
        )

    if not title.strip():
        raise HTTPException(
            status_code=400,
            detail="Material title is required."
        )

    if not academic_session.strip() or not semester.strip():
        raise HTTPException(
            status_code=400,
            detail="Academic session and semester are required."
        )

    course = db.query(CourseDB).filter(
        CourseDB.id == course_id,
        CourseDB.is_active == 1
    ).first()

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Active course not found."
        )

    if role == "lecturer":
        assignment_exists = lecturer_has_course_access(
            db,
            current["id"],
            course_id,
            academic_session.strip(),
            semester.strip()
        )

        if not assignment_exists:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this course."
            )

        uploader = current["user"].full_name
    else:
        uploader = "Administrator"

    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="File type is not allowed."
        )

    destination = UPLOAD_DIR / f"{uuid4().hex}{extension}"
    file_size = 0

    try:
        with destination.open("wb") as output:
            while True:
                chunk = await file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="Maximum file size is 10 MB."
                    )

                output.write(chunk)

        if file_size == 0:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        document = DocumentDB(
            document_number=(
                f"AUM-MAT-{datetime.now().year}-"
                f"{uuid4().hex[:8].upper()}"
            ),
            title=title.strip(),
            document_type="course_material",
            file_path=str(destination),
            uploaded_by=uploader,
            owner_type="course",
            owner_id=course_id,
            academic_session=academic_session.strip(),
            semester=semester.strip(),
            status="active"
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        return {
            "message": "Course material uploaded successfully.",
            "document": document_response(document)
        }

    except Exception:
        if destination.exists():
            destination.unlink()

        db.rollback()
        raise

    finally:
        await file.close()


# ==========================================
# LIST COURSE MATERIALS
# ==========================================

@router.get("/course-materials")
def list_course_materials(
    course_id: int | None = Query(default=None),
    academic_session: str | None = Query(default=None),
    semester: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    query = db.query(DocumentDB).filter(
        DocumentDB.document_type == "course_material",
        DocumentDB.owner_type == "course",
        DocumentDB.status == "active"
    )

    if course_id is not None:
        query = query.filter(
            DocumentDB.owner_id == course_id
        )

    if academic_session:
        query = query.filter(
            DocumentDB.academic_session == academic_session
        )

    if semester:
        query = query.filter(
            DocumentDB.semester == semester
        )

    documents = query.order_by(
        DocumentDB.created_at.desc()
    ).all()

    result = []

    for document in documents:
        if not can_access_course_material(
            db,
            current,
            document
        ):
            continue

        course = db.query(CourseDB).filter(
            CourseDB.id == document.owner_id
        ).first()

        item = document_response(document)
        item["course_code"] = (
            course.course_code if course else None
        )
        item["course_name"] = (
            course.course_name if course else None
        )

        result.append(item)

    return result


# ==========================================
# DOWNLOAD COURSE MATERIAL
# ==========================================

@router.get("/course-materials/download/{document_id}")
def download_course_material(
    document_id: int,
    db: Session = Depends(get_db),
    current=Depends(get_current_user)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id,
        DocumentDB.document_type == "course_material",
        DocumentDB.owner_type == "course",
        DocumentDB.status == "active"
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Course material not found."
        )

    if not can_access_course_material(
        db,
        current,
        document
    ):
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to download this material."
        )

    file_path = validate_document_path(document)

    return FileResponse(
        path=str(file_path),
        filename=f"{document.document_number}{file_path.suffix}"
    )


# ==========================================
# GET ONE DOCUMENT
# ==========================================

@router.get("/{document_id}")
def get_document(
    document_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    return document_response(document)


# ==========================================
# ARCHIVE DOCUMENT
# ==========================================

@router.patch("/{document_id}/archive")
def archive_document(
    document_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    document.status = "archived"

    db.commit()
    db.refresh(document)

    return {
        "message": "Document archived successfully.",
        "document": document_response(document)
    }


# ==========================================
# RESTORE DOCUMENT
# ==========================================

@router.patch("/{document_id}/restore")
def restore_document(
    document_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    document.status = "active"

    db.commit()
    db.refresh(document)

    return {
        "message": "Document restored successfully.",
        "document": document_response(document)
    }


# ==========================================
# DELETE DOCUMENT
# ==========================================

@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    document = db.query(DocumentDB).filter(
        DocumentDB.id == document_id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    file_path = Path(document.file_path).resolve()

    if not file_path.is_relative_to(UPLOAD_DIR):
        raise HTTPException(
            status_code=403,
            detail="Invalid document file path."
        )

    db.delete(document)
    db.commit()

    if file_path.is_file():
        file_path.unlink()

    return {
        "message": "Document deleted successfully."
    }
