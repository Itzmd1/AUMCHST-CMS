from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.inventory import InventoryDB, StockMovementDB


router = APIRouter(
    prefix="/inventory",
    tags=["Inventory Management"]
)


# ==========================================
# SCHEMAS
# ==========================================

class InventoryCreate(BaseModel):
    item_code: str = Field(min_length=2, max_length=50)
    item_name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=100)
    description: str | None = None
    quantity: int = Field(default=0, ge=0)
    minimum_stock: int = Field(default=5, ge=0)
    unit: str = Field(min_length=1, max_length=50)
    unit_price: Decimal = Field(default=Decimal("0"), ge=0)
    supplier_name: str | None = None
    storage_location: str | None = None


class InventoryUpdate(BaseModel):
    item_name: str | None = None
    category: str | None = None
    description: str | None = None
    minimum_stock: int | None = Field(default=None, ge=0)
    unit: str | None = None
    unit_price: Decimal | None = Field(default=None, ge=0)
    supplier_name: str | None = None
    storage_location: str | None = None
    status: str | None = None


class StockMovementCreate(BaseModel):
    item_id: int
    movement_type: str
    quantity: int = Field(gt=0)
    reference: str | None = None
    remarks: str | None = None


# ==========================================
# RESPONSE HELPERS
# ==========================================

def item_response(item):
    return {
        "id": item.id,
        "item_code": item.item_code,
        "item_name": item.item_name,
        "category": item.category,
        "description": item.description,
        "quantity": item.quantity,
        "minimum_stock": item.minimum_stock,
        "unit": item.unit,
        "unit_price": float(item.unit_price or 0),
        "supplier_name": item.supplier_name,
        "storage_location": item.storage_location,
        "status": item.status,
        "stock_value": float(
            (item.unit_price or 0) * item.quantity
        ),
        "low_stock": item.quantity <= item.minimum_stock,
        "created_at": item.created_at
    }


def movement_response(movement, db):
    item = db.query(InventoryDB).filter(
        InventoryDB.id == movement.item_id
    ).first()

    return {
        "id": movement.id,
        "item_id": movement.item_id,
        "item_code": item.item_code if item else None,
        "item_name": item.item_name if item else None,
        "movement_type": movement.movement_type,
        "quantity": movement.quantity,
        "reference": movement.reference,
        "remarks": movement.remarks,
        "created_at": movement.created_at
    }


# ==========================================
# CREATE INVENTORY ITEM
# ==========================================

@router.post("/")
def create_inventory_item(
    data: InventoryCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    code = data.item_code.strip().upper()

    existing = db.query(InventoryDB).filter(
        InventoryDB.item_code == code
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Item code already exists."
        )

    values = data.dict()
    values["item_code"] = code

    item = InventoryDB(**values)

    db.add(item)
    db.commit()
    db.refresh(item)

    if item.quantity > 0:
        movement = StockMovementDB(
            item_id=item.id,
            movement_type="stock_in",
            quantity=item.quantity,
            reference="INITIAL STOCK",
            remarks="Initial inventory registration"
        )
        db.add(movement)
        db.commit()

    return {
        "message": "Inventory item registered successfully.",
        "item": item_response(item)
    }


# ==========================================
# LIST INVENTORY
# ==========================================

@router.get("/")
def list_inventory(
    category: str | None = None,
    status: str | None = None,
    search: str | None = None,
    low_stock: bool = False,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(InventoryDB)

    if category:
        query = query.filter(
            InventoryDB.category == category
        )

    if status:
        query = query.filter(
            InventoryDB.status == status
        )

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (InventoryDB.item_name.ilike(term)) |
            (InventoryDB.item_code.ilike(term))
        )

    if low_stock:
        query = query.filter(
            InventoryDB.quantity <= InventoryDB.minimum_stock
        )

    items = query.order_by(
        InventoryDB.item_name.asc()
    ).all()

    return [item_response(item) for item in items]


# ==========================================
# LOW STOCK
# ==========================================

@router.get("/low-stock")
def low_stock_items(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    items = db.query(InventoryDB).filter(
        InventoryDB.quantity <= InventoryDB.minimum_stock,
        InventoryDB.status == "active"
    ).order_by(InventoryDB.quantity.asc()).all()

    return [item_response(item) for item in items]


# ==========================================
# INVENTORY SUMMARY
# ==========================================

@router.get("/summary")
def inventory_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    items = db.query(InventoryDB).all()

    total_items = len(items)
    total_quantity = sum(item.quantity for item in items)

    stock_value = sum(
        (item.unit_price or 0) * item.quantity
        for item in items
    )

    low_stock = sum(
        1 for item in items
        if item.status == "active"
        and item.quantity <= item.minimum_stock
    )

    active_items = sum(
        1 for item in items
        if item.status == "active"
    )

    return {
        "total_items": total_items,
        "active_items": active_items,
        "total_quantity": total_quantity,
        "low_stock_items": low_stock,
        "total_stock_value": float(stock_value)
    }


# ==========================================
# GET SINGLE ITEM
# ==========================================

@router.get("/{item_id}")
def get_inventory_item(
    item_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(InventoryDB).filter(
        InventoryDB.id == item_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found."
        )

    return item_response(item)


# ==========================================
# UPDATE ITEM
# ==========================================

@router.put("/{item_id}")
def update_inventory_item(
    item_id: int,
    data: InventoryUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(InventoryDB).filter(
        InventoryDB.id == item_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found."
        )

    values = data.dict(exclude_unset=True)

    if "status" in values:
        if values["status"] not in ["active", "inactive"]:
            raise HTTPException(
                status_code=400,
                detail="Invalid inventory status."
            )

    for key, value in values.items():
        setattr(item, key, value)

    db.commit()
    db.refresh(item)

    return {
        "message": "Inventory item updated successfully.",
        "item": item_response(item)
    }


# ==========================================
# STOCK MOVEMENT
# ==========================================

@router.post("/movements")
def create_stock_movement(
    data: StockMovementCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    if data.movement_type not in ["stock_in", "stock_out"]:
        raise HTTPException(
            status_code=400,
            detail="Movement type must be stock_in or stock_out."
        )

    item = db.query(InventoryDB).filter(
        InventoryDB.id == data.item_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found."
        )

    if item.status != "active":
        raise HTTPException(
            status_code=400,
            detail="Inactive inventory items cannot receive movements."
        )

    if data.movement_type == "stock_out":
        if data.quantity > item.quantity:
            raise HTTPException(
                status_code=400,
                detail="Insufficient stock quantity."
            )

        item.quantity -= data.quantity

    else:
        item.quantity += data.quantity

    movement = StockMovementDB(
        item_id=item.id,
        movement_type=data.movement_type,
        quantity=data.quantity,
        reference=data.reference,
        remarks=data.remarks
    )

    db.add(movement)
    db.commit()
    db.refresh(movement)
    db.refresh(item)

    return {
        "message": "Stock movement recorded successfully.",
        "item": item_response(item),
        "movement": movement_response(movement, db)
    }


# ==========================================
# MOVEMENT HISTORY
# ==========================================

@router.get("/movements/history")
def movement_history(
    item_id: int | None = None,
    movement_type: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    query = db.query(StockMovementDB)

    if item_id:
        query = query.filter(
            StockMovementDB.item_id == item_id
        )

    if movement_type:
        query = query.filter(
            StockMovementDB.movement_type == movement_type
        )

    movements = query.order_by(
        StockMovementDB.created_at.desc()
    ).all()

    return [
        movement_response(movement, db)
        for movement in movements
    ]


# ==========================================
# DELETE ITEM
# ==========================================

@router.delete("/{item_id}")
def delete_inventory_item(
    item_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin)
):
    item = db.query(InventoryDB).filter(
        InventoryDB.id == item_id
    ).first()

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Inventory item not found."
        )

    movements = db.query(StockMovementDB).filter(
        StockMovementDB.item_id == item_id
    ).first()

    if movements:
        raise HTTPException(
            status_code=400,
            detail="Item has stock history. Deactivate it instead."
        )

    db.delete(item)
    db.commit()

    return {
        "message": "Inventory item deleted successfully."
    }
