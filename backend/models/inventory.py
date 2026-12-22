from sqlalchemy import (
    Column,
    Integer,
    String,
    Numeric,
    DateTime,
    ForeignKey
)
from sqlalchemy.sql import func

from backend.database import Base


class InventoryDB(Base):
    __tablename__ = "inventory"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    item_code = Column(
        String(50),
        unique=True,
        nullable=False,
        index=True
    )

    item_name = Column(
        String(200),
        nullable=False
    )

    category = Column(
        String(100),
        nullable=False
    )

    description = Column(
        String(500),
        nullable=True
    )

    quantity = Column(
        Integer,
        default=0,
        nullable=False
    )

    minimum_stock = Column(
        Integer,
        default=5,
        nullable=False
    )

    unit = Column(
        String(50),
        nullable=False
    )

    unit_price = Column(
        Numeric(12, 2),
        default=0,
        nullable=False
    )

    supplier_name = Column(
        String(150),
        nullable=True
    )

    storage_location = Column(
        String(150),
        nullable=True
    )

    status = Column(
        String(30),
        default="active",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class StockMovementDB(Base):
    __tablename__ = "stock_movements"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    item_id = Column(
        Integer,
        ForeignKey("inventory.id"),
        nullable=False
    )

    movement_type = Column(
        String(30),
        nullable=False
    )

    quantity = Column(
        Integer,
        nullable=False
    )

    reference = Column(
        String(100),
        nullable=True
    )

    remarks = Column(
        String(500),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
