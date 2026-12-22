from sqlalchemy import select, func
from sqlalchemy.dialects.sqlite import insert

from backend.models.programme import ProgrammeDB
from backend.models.registration_sequence import RegistrationSequenceDB


PROGRAMME_PREFIXES = {
    "public health": "PH",
    "community health": "CM",
    "basic health orientation": "BHO",
    "remedial studies": "RM",
}


def generate_registration_number(
    db,
    programme_id: int,
    academic_year: int
) -> str:
    if academic_year < 2000 or academic_year > 2100:
        raise ValueError("Invalid academic year.")

    programme = db.query(ProgrammeDB).filter(
        ProgrammeDB.id == programme_id
    ).first()

    if not programme:
        raise ValueError("Programme not found.")

    programme_name = programme.programme_name.strip().lower()
    programme_code = PROGRAMME_PREFIXES.get(programme_name)

    if not programme_code:
        raise ValueError(
            f"Registration number prefix is not configured "
            f"for programme: {programme.programme_name}"
        )

    prefix = f"AUM/{programme_code}/{academic_year}/"

    existing_numbers = db.execute(
        select(RegistrationSequenceDB.last_number).where(
            RegistrationSequenceDB.programme_code == programme_code,
            RegistrationSequenceDB.academic_year == academic_year
        )
    ).scalar_one_or_none()

    if existing_numbers is None:
        from backend.models.student import StudentDB
        from backend.models.admission import AdmissionDB

        student_numbers = db.query(
            StudentDB.registration_number
        ).filter(
            StudentDB.registration_number.like(f"{prefix}%")
        ).all()

        admission_numbers = db.query(
            AdmissionDB.admission_number
        ).filter(
            AdmissionDB.admission_number.like(f"{prefix}%")
        ).all()

        used_numbers = []

        for row in student_numbers + admission_numbers:
            value = row[0]
            try:
                used_numbers.append(int(value.rsplit("/", 1)[1]))
            except (ValueError, IndexError, AttributeError):
                continue

        initial_number = max(used_numbers, default=0) + 1
    else:
        initial_number = 1

    statement = (
        insert(RegistrationSequenceDB)
        .values(
            programme_code=programme_code,
            academic_year=academic_year,
            last_number=initial_number
        )
        .on_conflict_do_update(
            index_elements=[
                RegistrationSequenceDB.programme_code,
                RegistrationSequenceDB.academic_year
            ],
            set_={
                "last_number": RegistrationSequenceDB.last_number + 1
            }
        )
        .returning(RegistrationSequenceDB.last_number)
    )

    next_number = db.execute(statement).scalar_one()

    return f"{prefix}{next_number:04d}"
