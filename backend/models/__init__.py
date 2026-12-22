from backend.models.student import StudentDB
from backend.models.admission import AdmissionDB
from backend.models.admission_card import AdmissionCardDB
from backend.models.department import DepartmentDB
from backend.models.course import CourseDB
from backend.models.lecturer import LecturerDB
from backend.models.attendance import AttendanceDB
from backend.models.certificate import CertificateDB
from backend.models.payment import PaymentDB
from backend.models.timetable import TimetableDB
from backend.models.staff import StaffDB
from backend.models.payroll import PayrollDB

from backend.models.hostel import (
    HostelDB,
    HostelRoomDB,
    HostelAllocationDB,
)

from backend.models.library import (
    LibraryBookDB,
    LibraryLoanDB,
)

from backend.models.inventory import (
    InventoryDB,
    StockMovementDB,
)

from backend.models.transport import (
    VehicleDB,
    TransportRouteDB,
    StudentTransportDB,
)

from backend.models.academic_calendar import AcademicCalendarDB
from backend.models.cms import WebsiteContentDB
from backend.models.complaint import ComplaintDB
from backend.models.document import DocumentDB
from backend.models.result import ResultDB
from backend.models.id_card import StudentIDCardDB
from backend.models.programme import ProgrammeDB
from backend.models.course_registration import CourseRegistrationDB
from backend.models.fee_structure import FeeStructureDB

from backend.models.notification import NotificationDB

from backend.models.password_reset import StudentPasswordResetDB
from backend.models.system_setting import SystemSettingDB
from backend.models.level import LevelDB
from backend.models.registration_sequence import RegistrationSequenceDB
from backend.models.student_registration_history import StudentRegistrationHistoryDB

from backend.models.student_promotion import StudentPromotionDB

from backend.models.staff_id_card import StaffIDCardDB
from backend.models.lecturer_id_card import LecturerIDCardDB
