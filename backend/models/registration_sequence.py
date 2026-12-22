from sqlalchemy import Column, Integer, String, UniqueConstraint
from backend.database import Base


class RegistrationSequenceDB(Base):
    __tablename__ = "registration_sequences"

    id = Column(Integer, primary_key=True, index=True)

    programme_code = Column(String(20), nullable=False)
    academic_year = Column(Integer, nullable=False)
    last_number = Column(Integer, nullable=False, default=0)

    __table_args__ = (
        UniqueConstraint(
            "programme_code",
            "academic_year",
            name="uq_registration_sequence_programme_year"
        ),
    )
