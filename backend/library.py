from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database import get_db
from backend.auth import require_admin
from backend.models.library import LibraryBookDB, LibraryLoanDB
from backend.models.student import StudentDB


router = APIRouter(
    prefix="/library",
    tags=["Library Management"]
)


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

class LibraryBookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    author: str = Field(..., min_length=1, max_length=150)
    isbn: str | None = None
    category: str
    publisher: str | None = None
    publication_year: int | None = None
    total_copies: int = Field(default=1, ge=1)
    shelf_location: str | None = None


class LibraryBookUpdate(BaseModel):
    title: str | None = None
    author: str | None = None
    isbn: str | None = None
    category: str | None = None
    publisher: str | None = None
    publication_year: int | None = None
    total_copies: int | None = Field(default=None, ge=1)
    shelf_location: str | None = None


class LibraryLoanCreate(BaseModel):
    book_id: int
    student_id: int
    due_date: datetime


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def book_data(book):
    return {
        "id": book.id,
        "title": book.title,
        "author": book.author,
        "isbn": book.isbn,
        "category": book.category,
        "publisher": book.publisher,
        "publication_year": book.publication_year,
        "total_copies": book.total_copies,
        "available_copies": book.available_copies,
        "shelf_location": book.shelf_location,
        "created_at": book.created_at
    }


def loan_data(loan, db):
    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == loan.book_id
    ).first()

    student = db.query(StudentDB).filter(
        StudentDB.id == loan.student_id
    ).first()

    return {
        "id": loan.id,
        "book_id": loan.book_id,
        "book_title": book.title if book else "Unknown",
        "student_id": loan.student_id,
        "student_name": student.full_name if student else "Unknown",
        "registration_number": (
            student.registration_number if student else None
        ),
        "issue_date": loan.issue_date,
        "due_date": loan.due_date,
        "return_date": loan.return_date,
        "status": loan.status
    }


# ==========================================
# BOOK MANAGEMENT
# ==========================================

@router.post("/books")
def add_book(
    data: LibraryBookCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    if data.isbn:
        existing = db.query(LibraryBookDB).filter(
            LibraryBookDB.isbn == data.isbn
        ).first()

        if existing:
            raise HTTPException(
                status_code=400,
                detail="A book with this ISBN already exists."
            )

    book = LibraryBookDB(
        title=data.title,
        author=data.author,
        isbn=data.isbn,
        category=data.category,
        publisher=data.publisher,
        publication_year=data.publication_year,
        total_copies=data.total_copies,
        available_copies=data.total_copies,
        shelf_location=data.shelf_location
    )

    db.add(book)
    db.commit()
    db.refresh(book)

    return {
        "message": "Book added successfully.",
        "book": book_data(book)
    }


@router.get("/books")
def get_books(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    books = db.query(LibraryBookDB).order_by(
        LibraryBookDB.title.asc()
    ).all()

    return [book_data(book) for book in books]


@router.get("/books/{book_id}")
def get_book(
    book_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == book_id
    ).first()

    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    return book_data(book)


@router.put("/books/{book_id}")
def update_book(
    book_id: int,
    data: LibraryBookUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == book_id
    ).first()

    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    changes = data.model_dump(exclude_unset=True)

    if "isbn" in changes and changes["isbn"]:
        duplicate = db.query(LibraryBookDB).filter(
            LibraryBookDB.isbn == changes["isbn"],
            LibraryBookDB.id != book_id
        ).first()

        if duplicate:
            raise HTTPException(
                status_code=400,
                detail="This ISBN belongs to another book."
            )

    if "total_copies" in changes:
        borrowed = book.total_copies - book.available_copies

        if changes["total_copies"] < borrowed:
            raise HTTPException(
                status_code=400,
                detail="Total copies cannot be less than copies currently borrowed."
            )

        book.available_copies = changes["total_copies"] - borrowed

    for field, value in changes.items():
        setattr(book, field, value)

    db.commit()
    db.refresh(book)

    return {
        "message": "Book updated successfully.",
        "book": book_data(book)
    }


@router.delete("/books/{book_id}")
def delete_book(
    book_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == book_id
    ).first()

    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    loan_exists = db.query(LibraryLoanDB).filter(
        LibraryLoanDB.book_id == book_id
    ).first()

    if loan_exists:
        raise HTTPException(
            status_code=400,
            detail="This book has loan history and cannot be deleted."
        )

    db.delete(book)
    db.commit()

    return {"message": "Book deleted successfully."}


# ==========================================
# ISSUE BOOK TO STUDENT
# ==========================================

@router.post("/loans")
def issue_book(
    data: LibraryLoanCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == data.book_id
    ).first()

    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    if book.available_copies < 1:
        raise HTTPException(
            status_code=400,
            detail="No available copy of this book."
        )

    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id
    ).first()

    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    if data.due_date <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=400,
            detail="Due date must be in the future."
        )

    loan = LibraryLoanDB(
        book_id=data.book_id,
        student_id=data.student_id,
        issue_date=datetime.now(timezone.utc),
        due_date=data.due_date,
        status="borrowed"
    )

    book.available_copies -= 1

    db.add(loan)
    db.commit()
    db.refresh(loan)

    return {
        "message": "Book issued successfully.",
        "loan": loan_data(loan, db)
    }


# ==========================================
# LOAN MANAGEMENT
# ==========================================

@router.get("/loans")
def get_all_loans(
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(LibraryLoanDB)

    if status:
        query = query.filter(LibraryLoanDB.status == status)

    loans = query.order_by(
        LibraryLoanDB.created_at.desc()
    ).all()

    return [loan_data(loan, db) for loan in loans]


@router.get("/loans/student/{student_id}")
def get_student_loans(
    student_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    student = db.query(StudentDB).filter(
        StudentDB.id == student_id
    ).first()

    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    loans = db.query(LibraryLoanDB).filter(
        LibraryLoanDB.student_id == student_id
    ).order_by(LibraryLoanDB.created_at.desc()).all()

    return [loan_data(loan, db) for loan in loans]


@router.post("/loans/{loan_id}/return")
def return_book(
    loan_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    loan = db.query(LibraryLoanDB).filter(
        LibraryLoanDB.id == loan_id
    ).first()

    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found.")

    if loan.status == "returned":
        raise HTTPException(
            status_code=400,
            detail="This book has already been returned."
        )

    book = db.query(LibraryBookDB).filter(
        LibraryBookDB.id == loan.book_id
    ).first()

    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    loan.return_date = datetime.now(timezone.utc)
    loan.status = "returned"
    book.available_copies += 1

    db.commit()
    db.refresh(loan)

    return {
        "message": "Book returned successfully.",
        "loan": loan_data(loan, db)
    }


# ==========================================
# LIBRARY SUMMARY
# ==========================================

@router.get("/summary")
def library_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    total_books = db.query(func.count(LibraryBookDB.id)).scalar() or 0

    total_copies = db.query(
        func.coalesce(func.sum(LibraryBookDB.total_copies), 0)
    ).scalar()

    available_copies = db.query(
        func.coalesce(func.sum(LibraryBookDB.available_copies), 0)
    ).scalar()

    borrowed_books = db.query(func.count(LibraryLoanDB.id)).filter(
        LibraryLoanDB.status == "borrowed"
    ).scalar() or 0

    overdue_books = db.query(func.count(LibraryLoanDB.id)).filter(
        LibraryLoanDB.status == "borrowed",
        LibraryLoanDB.due_date < datetime.now(timezone.utc)
    ).scalar() or 0

    return {
        "total_book_titles": total_books,
        "total_copies": total_copies,
        "available_copies": available_copies,
        "borrowed_books": borrowed_books,
        "overdue_books": overdue_books
    }
