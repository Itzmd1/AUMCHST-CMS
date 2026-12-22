from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import require_admin
from backend.models.transport import (
    VehicleDB,
    TransportRouteDB,
    StudentTransportDB,
)
from backend.models.student import StudentDB


router = APIRouter(
    prefix="/transport",
    tags=["Transport Management"]
)


# ==========================================
# SCHEMAS
# ==========================================

class VehicleCreate(BaseModel):
    vehicle_number: str = Field(..., min_length=1, max_length=50)
    registration_number: str = Field(..., min_length=1, max_length=50)
    vehicle_type: str = Field(..., min_length=1, max_length=100)
    brand: str | None = None
    model: str | None = None
    capacity: int = Field(..., gt=0)
    driver_name: str | None = None
    driver_phone: str | None = None
    status: str = "active"


class VehicleUpdate(BaseModel):
    vehicle_number: str | None = None
    registration_number: str | None = None
    vehicle_type: str | None = None
    brand: str | None = None
    model: str | None = None
    capacity: int | None = Field(None, gt=0)
    driver_name: str | None = None
    driver_phone: str | None = None
    status: str | None = None


class RouteCreate(BaseModel):
    route_name: str = Field(..., min_length=1, max_length=150)
    departure_location: str
    destination: str
    transport_fee: Decimal = Field(..., ge=0)
    status: str = "active"


class RouteUpdate(BaseModel):
    route_name: str | None = None
    departure_location: str | None = None
    destination: str | None = None
    transport_fee: Decimal | None = Field(None, ge=0)
    status: str | None = None


class StudentTransportCreate(BaseModel):
    student_id: int
    route_id: int
    vehicle_id: int | None = None
    academic_session: str
    status: str = "active"


class StudentTransportUpdate(BaseModel):
    route_id: int | None = None
    vehicle_id: int | None = None
    academic_session: str | None = None
    status: str | None = None


# ==========================================
# RESPONSE HELPERS
# ==========================================

def vehicle_response(vehicle):
    return {
        "id": vehicle.id,
        "vehicle_number": vehicle.vehicle_number,
        "registration_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type,
        "brand": vehicle.brand,
        "model": vehicle.model,
        "capacity": vehicle.capacity,
        "driver_name": vehicle.driver_name,
        "driver_phone": vehicle.driver_phone,
        "status": vehicle.status,
    }


def route_response(route):
    return {
        "id": route.id,
        "route_name": route.route_name,
        "departure_location": route.departure_location,
        "destination": route.destination,
        "transport_fee": float(route.transport_fee or 0),
        "status": route.status,
    }


def student_transport_response(record, db):
    student = db.query(StudentDB).filter(
        StudentDB.id == record.student_id
    ).first()

    route = db.query(TransportRouteDB).filter(
        TransportRouteDB.id == record.route_id
    ).first()

    vehicle = None
    if record.vehicle_id:
        vehicle = db.query(VehicleDB).filter(
            VehicleDB.id == record.vehicle_id
        ).first()

    return {
        "id": record.id,
        "student_id": record.student_id,
        "registration_number": getattr(student, "registration_number", None),
        "student_name": getattr(student, "full_name", None),
        "route_id": record.route_id,
        "route_name": route.route_name if route else None,
        "transport_fee": float(route.transport_fee or 0) if route else 0,
        "vehicle_id": record.vehicle_id,
        "vehicle_number": vehicle.vehicle_number if vehicle else None,
        "academic_session": record.academic_session,
        "status": record.status,
    }


# ==========================================
# VEHICLE MANAGEMENT
# ==========================================

@router.post("/vehicles")
def create_vehicle(
    data: VehicleCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    if db.query(VehicleDB).filter(
        VehicleDB.vehicle_number == data.vehicle_number
    ).first():
        raise HTTPException(400, "Vehicle number already exists")

    if db.query(VehicleDB).filter(
        VehicleDB.registration_number == data.registration_number
    ).first():
        raise HTTPException(400, "Registration number already exists")

    vehicle = VehicleDB(**data.dict())
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)

    return vehicle_response(vehicle)


@router.get("/vehicles")
def list_vehicles(
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    query = db.query(VehicleDB)

    if status:
        query = query.filter(VehicleDB.status == status)

    return [vehicle_response(v) for v in query.order_by(VehicleDB.id.desc()).all()]


@router.put("/vehicles/{vehicle_id}")
def update_vehicle(
    vehicle_id: int,
    data: VehicleUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    vehicle = db.query(VehicleDB).filter(
        VehicleDB.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(404, "Vehicle not found")

    changes = data.dict(exclude_unset=True)

    for field in ("vehicle_number", "registration_number"):
        value = changes.get(field)
        if value and db.query(VehicleDB).filter(
            getattr(VehicleDB, field) == value,
            VehicleDB.id != vehicle_id
        ).first():
            raise HTTPException(400, f"{field} already exists")

    for key, value in changes.items():
        setattr(vehicle, key, value)

    db.commit()
    db.refresh(vehicle)
    return vehicle_response(vehicle)


@router.delete("/vehicles/{vehicle_id}")
def delete_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    vehicle = db.query(VehicleDB).filter(
        VehicleDB.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(404, "Vehicle not found")

    assigned = db.query(StudentTransportDB).filter(
        StudentTransportDB.vehicle_id == vehicle_id
    ).first()

    if assigned:
        raise HTTPException(
            400,
            "Vehicle has transport records. Set its status to inactive instead."
        )

    db.delete(vehicle)
    db.commit()
    return {"message": "Vehicle deleted successfully"}


# ==========================================
# ROUTE MANAGEMENT
# ==========================================

@router.post("/routes")
def create_route(
    data: RouteCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    route = TransportRouteDB(**data.dict())
    db.add(route)
    db.commit()
    db.refresh(route)

    return route_response(route)


@router.get("/routes")
def list_routes(
    status: str | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    query = db.query(TransportRouteDB)

    if status:
        query = query.filter(TransportRouteDB.status == status)

    return [route_response(r) for r in query.order_by(TransportRouteDB.id.desc()).all()]


@router.put("/routes/{route_id}")
def update_route(
    route_id: int,
    data: RouteUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    route = db.query(TransportRouteDB).filter(
        TransportRouteDB.id == route_id
    ).first()

    if not route:
        raise HTTPException(404, "Transport route not found")

    for key, value in data.dict(exclude_unset=True).items():
        setattr(route, key, value)

    db.commit()
    db.refresh(route)
    return route_response(route)


@router.delete("/routes/{route_id}")
def delete_route(
    route_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    route = db.query(TransportRouteDB).filter(
        TransportRouteDB.id == route_id
    ).first()

    if not route:
        raise HTTPException(404, "Transport route not found")

    assigned = db.query(StudentTransportDB).filter(
        StudentTransportDB.route_id == route_id
    ).first()

    if assigned:
        raise HTTPException(
            400,
            "Route has student records. Set its status to inactive instead."
        )

    db.delete(route)
    db.commit()
    return {"message": "Transport route deleted successfully"}


# ==========================================
# STUDENT TRANSPORT REGISTRATION
# ==========================================

@router.post("/registrations")
def register_student_transport(
    data: StudentTransportCreate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    student = db.query(StudentDB).filter(
        StudentDB.id == data.student_id
    ).first()

    if not student:
        raise HTTPException(404, "Student not found")

    route = db.query(TransportRouteDB).filter(
        TransportRouteDB.id == data.route_id
    ).first()

    if not route or route.status != "active":
        raise HTTPException(400, "Active transport route not found")

    if data.vehicle_id:
        vehicle = db.query(VehicleDB).filter(
            VehicleDB.id == data.vehicle_id
        ).first()

        if not vehicle or vehicle.status != "active":
            raise HTTPException(400, "Active vehicle not found")

        occupied = db.query(StudentTransportDB).filter(
            StudentTransportDB.vehicle_id == data.vehicle_id,
            StudentTransportDB.status == "active"
        ).count()

        if occupied >= vehicle.capacity:
            raise HTTPException(400, "Vehicle capacity is full")

    existing = db.query(StudentTransportDB).filter(
        StudentTransportDB.student_id == data.student_id,
        StudentTransportDB.academic_session == data.academic_session,
        StudentTransportDB.status == "active"
    ).first()

    if existing:
        raise HTTPException(
            400,
            "Student already has active transport registration for this session"
        )

    record = StudentTransportDB(**data.dict())
    db.add(record)
    db.commit()
    db.refresh(record)

    return student_transport_response(record, db)


@router.get("/registrations")
def list_student_transport(
    academic_session: str | None = None,
    status: str | None = None,
    route_id: int | None = None,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    query = db.query(StudentTransportDB)

    if academic_session:
        query = query.filter(
            StudentTransportDB.academic_session == academic_session
        )

    if status:
        query = query.filter(StudentTransportDB.status == status)

    if route_id:
        query = query.filter(StudentTransportDB.route_id == route_id)

    records = query.order_by(StudentTransportDB.id.desc()).all()

    return [student_transport_response(r, db) for r in records]


@router.put("/registrations/{registration_id}")
def update_student_transport(
    registration_id: int,
    data: StudentTransportUpdate,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    record = db.query(StudentTransportDB).filter(
        StudentTransportDB.id == registration_id
    ).first()

    if not record:
        raise HTTPException(404, "Transport registration not found")

    changes = data.dict(exclude_unset=True)

    route_id = changes.get("route_id", record.route_id)
    route = db.query(TransportRouteDB).filter(
        TransportRouteDB.id == route_id
    ).first()

    if not route or route.status != "active":
        raise HTTPException(400, "Active transport route not found")

    vehicle_id = changes.get("vehicle_id", record.vehicle_id)

    if vehicle_id:
        vehicle = db.query(VehicleDB).filter(
            VehicleDB.id == vehicle_id
        ).first()

        if not vehicle or vehicle.status != "active":
            raise HTTPException(400, "Active vehicle not found")

        occupied = db.query(StudentTransportDB).filter(
            StudentTransportDB.vehicle_id == vehicle_id,
            StudentTransportDB.status == "active",
            StudentTransportDB.id != registration_id
        ).count()

        if occupied >= vehicle.capacity:
            raise HTTPException(400, "Vehicle capacity is full")

    for key, value in changes.items():
        setattr(record, key, value)

    db.commit()
    db.refresh(record)

    return student_transport_response(record, db)


@router.delete("/registrations/{registration_id}")
def cancel_student_transport(
    registration_id: int,
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    record = db.query(StudentTransportDB).filter(
        StudentTransportDB.id == registration_id
    ).first()

    if not record:
        raise HTTPException(404, "Transport registration not found")

    record.status = "cancelled"
    db.commit()

    return {"message": "Student transport registration cancelled"}


# ==========================================
# TRANSPORT SUMMARY
# ==========================================

@router.get("/summary")
def transport_summary(
    db: Session = Depends(get_db),
    admin=Depends(require_admin),
):
    return {
        "total_vehicles": db.query(VehicleDB).count(),
        "active_vehicles": db.query(VehicleDB).filter(
            VehicleDB.status == "active"
        ).count(),
        "total_routes": db.query(TransportRouteDB).count(),
        "active_routes": db.query(TransportRouteDB).filter(
            TransportRouteDB.status == "active"
        ).count(),
        "total_registrations": db.query(StudentTransportDB).count(),
        "active_registrations": db.query(StudentTransportDB).filter(
            StudentTransportDB.status == "active"
        ).count(),
    }
