from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    Date,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func

from backend.database import Base


class PayrollDB(Base):
    __tablename__ = "payrolls"

    id = Column(Integer, primary_key=True, index=True)

    employee_type = Column(
        String(20),
        default="staff",
        nullable=False,
        index=True
    )

    staff_id = Column(
        Integer,
        ForeignKey("staff.id"),
        nullable=True,
        index=True
    )

    lecturer_id = Column(
        Integer,
        ForeignKey("lecturers.id"),
        nullable=True,
        index=True
    )

    payroll_reference = Column(
        String(100),
        unique=True,
        nullable=False
    )

    basic_salary = Column(Numeric(12, 2), nullable=False)
    allowances = Column(Numeric(12, 2), default=0, nullable=False)
    bonuses = Column(Numeric(12, 2), default=0, nullable=False)
    deductions = Column(Numeric(12, 2), default=0, nullable=False)
    gross_salary = Column(Numeric(12, 2), nullable=False)
    net_salary = Column(Numeric(12, 2), nullable=False)

    payment_month = Column(String(20), nullable=False)
    payment_date = Column(Date, nullable=True)
    payment_method = Column(String(50), nullable=True)

    payment_status = Column(
        String(30),
        default="pending",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
