from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func

from backend.database import Base


class LibraryBookDB(Base):
    __tablename__ = "library_books"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(200), nullable=False, index=True)
    author = Column(String(150), nullable=False)

    isbn = Column(String(30), unique=True, nullable=True)

    category = Column(String(100), nullable=False)
    publisher = Column(String(150), nullable=True)

    publication_year = Column(Integer, nullable=True)

    total_copies = Column(Integer, default=1, nullable=False)
    available_copies = Column(Integer, default=1, nullable=False)

    shelf_location = Column(String(100), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class LibraryLoanDB(Base):
    __tablename__ = "library_loans"

    id = Column(Integer, primary_key=True, index=True)

    book_id = Column(
        Integer,
        ForeignKey("library_books.id"),
        nullable=False
    )

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    issue_date = Column(DateTime(timezone=True), nullable=False)
    due_date = Column(DateTime(timezone=True), nullable=False)
    return_date = Column(DateTime(timezone=True), nullable=True)

    status = Column(String(30), default="borrowed", nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
