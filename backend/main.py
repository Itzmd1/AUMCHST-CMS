from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from backend.database import Base, engine

# =====================================
# LOAD DATABASE MODELS
# =====================================

import backend.models

Base.metadata.create_all(bind=engine)


# =====================================
# APPLICATION CONFIGURATION
# =====================================

app = FastAPI(
    title="AUM College of Health Science and Technology",
    description="College Management System API",
    version="1.0.0"
)


# =====================================
# CORS CONFIGURATION
# =====================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# =====================================
# DIRECTORY CONFIGURATION
# =====================================

BASE_DIR = Path(__file__).resolve().parent.parent

FRONTEND_DIR = BASE_DIR / "frontend"
UPLOADS_DIR = BASE_DIR / "uploads"

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


# =====================================
# STATIC FILES
# =====================================

app.mount("/css", StaticFiles(directory=FRONTEND_DIR / "css"), name="css")
app.mount("/js", StaticFiles(directory=FRONTEND_DIR / "js"), name="js")
app.mount("/images", StaticFiles(directory=FRONTEND_DIR / "images"), name="images")
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")


# =====================================
# FRONTEND PAGE ROUTES
# =====================================

@app.get("/")
def home():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/lecturer-portal-page")
def lecturer_portal_page():
    return FileResponse("frontend/lecturer-portal.html")


@app.get("/admin-panel")
def admin_panel():
    return FileResponse(FRONTEND_DIR / "admin.html")


@app.get("/communications-page")
def communications_page():
    return FileResponse(FRONTEND_DIR / "communications.html")


@app.get("/admissions-page")
def admissions_page():
    return FileResponse(FRONTEND_DIR / "admissions.html")


@app.get("/admission-cards-page")
def admission_cards_page():
    return FileResponse(FRONTEND_DIR / "admission-cards.html")


@app.get("/configuration-page")
def configuration_page():
    return FileResponse(FRONTEND_DIR / "configuration.html")


@app.get("/online-admission")
def online_admission_page():
    return FileResponse(FRONTEND_DIR / "online-admission.html")


@app.get("/admission-letter.html")
def admission_letter_page():
    return FileResponse(FRONTEND_DIR / "admission-letter.html")


@app.get("/lecturers-page")
def lecturers_page():
    return FileResponse(FRONTEND_DIR / "lecturers.html")


@app.get("/student-management-page")
def student_management_page():
    return FileResponse(FRONTEND_DIR / "students.html")


@app.get("/student-portal-page")
def student_portal_page():
    return FileResponse(FRONTEND_DIR / "student-portal.html")


@app.get("/id-cards-page")
def id_cards_page():
    return FileResponse(FRONTEND_DIR / "id-cards.html")


@app.get("/verify-id/{card_number}")
def verify_id_page(card_number: str):
    return FileResponse(FRONTEND_DIR / "verify-id.html")


@app.get("/courses-page")
def courses_page():
    return FileResponse(FRONTEND_DIR / "courses.html")


@app.get("/course-registrations-page")
def course_registrations_page():
    return FileResponse(FRONTEND_DIR / "course-registrations.html")


@app.get("/departments-page")
def departments_page():
    return FileResponse(FRONTEND_DIR / "departments.html")


@app.get("/programmes-page")
def programmes_page():
    return FileResponse(FRONTEND_DIR / "programmes.html")



@app.get("/levels-page")
def levels_page():
    return FileResponse(FRONTEND_DIR / "levels.html")
@app.get("/student-promotions-page")
def student_promotions_page():
    return FileResponse(FRONTEND_DIR / "student-promotions.html")



@app.get("/fees-page")
def fees_page():
    return FileResponse(FRONTEND_DIR / "fees.html")


@app.get("/results-page")
def results_page():
    return FileResponse(FRONTEND_DIR / "results.html")


@app.get("/attendance-page")
def attendance_page():
    return FileResponse(FRONTEND_DIR / "attendance.html")


@app.get("/timetable-page")
def timetable_page():
    return FileResponse(FRONTEND_DIR / "timetable.html")


# =====================================
# HEALTH CHECK
# =====================================

@app.get("/public-academic-calendar-page")
def public_academic_calendar_page():
    return FileResponse(FRONTEND_DIR / "public-academic-calendar.html")


@app.get("/academic-calendar-page")
def academic_calendar_page():
    return FileResponse(FRONTEND_DIR / "academic-calendar.html")



@app.get("/library-page")
def library_page():
    return FileResponse(FRONTEND_DIR / "library.html")





@app.get("/transcripts-page")
def transcripts_page():
    return FileResponse("frontend/transcripts.html")

@app.get("/certificates-page")
def certificates_page():
    return FileResponse(FRONTEND_DIR / "certificates.html")


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "college": "AUM College of Health Science and Technology"
    }


# =====================================
# STUDENT MANAGEMENT API
# =====================================

from backend.students import router as students_router
app.include_router(students_router)

from backend.student_management import router as student_management_router
app.include_router(student_management_router)


# =====================================
# ADMISSIONS API
# =====================================

from backend.admissions import router as admissions_router
from backend.admission_cards import router as admission_cards_router
app.include_router(admissions_router)
app.include_router(admission_cards_router)


# =====================================
# ADMIN API
# =====================================

from backend.admin import router as admin_router
app.include_router(admin_router)


# =====================================
# LECTURER MANAGEMENT API
# =====================================

from backend.lecturers import router as lecturers_router
app.include_router(lecturers_router)


# =====================================
# DEPARTMENT MANAGEMENT API
# =====================================

from backend.departments import router as departments_router
app.include_router(departments_router)


# =====================================
# COURSE MANAGEMENT API
# =====================================

from backend.courses import router as courses_router
app.include_router(courses_router)


# =====================================
# PROGRAMME MANAGEMENT API
# =====================================

from backend.programmes import router as programmes_router
app.include_router(programmes_router)


# =====================================
# LEVEL MANAGEMENT API
# =====================================
from backend.levels import router as levels_router
app.include_router(levels_router)

from backend.student_promotions import router as student_promotions_router
app.include_router(student_promotions_router)



# =====================================
# STUDENT PORTAL API
# =====================================

from backend.student_portal import router as student_portal_router
app.include_router(student_portal_router)

from backend.communications import router as communications_router
app.include_router(communications_router)



# =====================================
# STUDENT COURSE REGISTRATION API
# =====================================

from backend.student_course_registration import router as student_course_registration_router
app.include_router(student_course_registration_router)


# =====================================
# EXAMINATION RESULTS API
# =====================================

from backend.results import router as results_router
app.include_router(results_router)


# =====================================
# STUDENT ID CARD API
# =====================================

from backend.id_cards import router as id_cards_router
app.include_router(id_cards_router)


# =====================================
# LECTURER PORTAL
# =====================================

from backend.lecturer_portal import router as lecturer_portal_router
app.include_router(lecturer_portal_router)


# =====================================
# ATTENDANCE MANAGEMENT API
# =====================================

from backend.attendance import router as attendance_router
app.include_router(attendance_router)


# =====================================
# FEE MANAGEMENT API
# =====================================

from backend.fees import router as fees_router
app.include_router(fees_router)


# =====================================
# TIMETABLE MANAGEMENT API
# =====================================

from backend.timetable import router as timetable_router
app.include_router(timetable_router)


# =====================================
# ACADEMIC CALENDAR API
# =====================================

from backend.academic_calendar import router as academic_calendar_router
app.include_router(academic_calendar_router)


# =====================================
# LIBRARY MANAGEMENT API
# =====================================

from backend.library import router as library_router
app.include_router(library_router)


# =====================================
# CERTIFICATE MANAGEMENT API
# =====================================

from backend.certificates import router as certificates_router
app.include_router(certificates_router)

from backend.transcripts import router as transcripts_router
app.include_router(transcripts_router)




@app.get("/transport-page")
def transport_page():
    return FileResponse("frontend/transport.html")


@app.get("/documents-page")
def documents_page():
    return FileResponse("frontend/documents.html")


@app.get("/complaints-page")
def complaints_page():
    return FileResponse("frontend/complaints.html")


@app.get("/cms-page")
def cms_page():
    return FileResponse("frontend/cms.html")


@app.get("/payroll-page")
def payroll_page():
    return FileResponse("frontend/payroll.html")


@app.get("/inventory-page")
def inventory_page():
    return FileResponse("frontend/inventory.html")


@app.get("/staff-page")
def staff_page():
    return FileResponse("frontend/staff.html")

@app.get("/hostel-page")
def hostel_page():
    return FileResponse("frontend/hostel.html")


@app.get("/reports-page")
def reports_page():
    return FileResponse("frontend/reports.html")


from backend.reports import router as reports_router

from backend.staff import router as staff_router
app.include_router(staff_router)

from backend.transport import router as transport_router
app.include_router(transport_router)

from backend.documents import router as documents_router
app.include_router(documents_router)

from backend.complaints import router as complaints_router
app.include_router(complaints_router)

from backend.cms import router as cms_router
app.include_router(cms_router)

from backend.payroll import router as payroll_router
app.include_router(payroll_router)

from backend.inventory import router as inventory_router
app.include_router(inventory_router)

from backend.hostel import router as hostel_router
app.include_router(hostel_router)

app.include_router(reports_router)
from backend.configuration import router as configuration_router
app.include_router(configuration_router)
