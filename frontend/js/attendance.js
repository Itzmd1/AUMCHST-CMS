"use strict";

// ==========================================
// AUMCHST ATTENDANCE MANAGEMENT SYSTEM
// ==========================================

const API = "/attendance";
const COURSE_API = "/courses";

const token =
    sessionStorage.getItem("aum_admin_token") ||
    sessionStorage.getItem("aum_lecturer_token");

let registeredStudents = [];


// ==========================================
// HELPER FUNCTIONS
// ==========================================

function headers() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    };
}

function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

async function apiRequest(url, options = {}) {
    if (!token) {
        throw new Error("Your session has expired. Please login again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            ...headers(),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Request failed.");
    }

    return data;
}


// ==========================================
// SET DEFAULT ATTENDANCE DATE
// ==========================================

function setTodayDate() {
    const today = new Date();
    const localDate = new Date(
        today.getTime() - today.getTimezoneOffset() * 60000
    ).toISOString().split("T")[0];

    document.getElementById("attendanceDate").value = localDate;
}


// ==========================================
// LOAD COURSES
// ==========================================

async function loadCourses() {
    const courseSelect = document.getElementById("courseSelect");
    const historyCourse = document.getElementById("historyCourse");

    try {
        const response = await fetch(`${COURSE_API}/`);

        if (!response.ok) {
            throw new Error("Unable to load courses.");
        }

        const courses = await response.json();

        courseSelect.innerHTML =
            '<option value="">Select Course</option>';

        historyCourse.innerHTML =
            '<option value="">All Courses</option>';

        courses.forEach(course => {
            if (!course.is_active) return;

            const option1 = document.createElement("option");
            option1.value = course.id;
            option1.textContent =
                `${course.course_code} - ${course.course_name}`;

            courseSelect.appendChild(option1);

            const option2 = document.createElement("option");
            option2.value = course.id;
            option2.textContent =
                `${course.course_code} - ${course.course_name}`;

            historyCourse.appendChild(option2);
        });

    } catch (error) {
        courseSelect.innerHTML =
            '<option value="">Unable to load courses</option>';

        console.error(error);
    }
}


// ==========================================
// LOAD REGISTERED STUDENTS
// ==========================================

async function loadStudents() {
    const courseId =
        document.getElementById("courseSelect").value;

    const academicSession =
        document.getElementById("academicSession").value.trim();

    const semester =
        document.getElementById("semester").value;

    const attendanceDate =
        document.getElementById("attendanceDate").value;

    if (!courseId || !academicSession || !semester || !attendanceDate) {
        showMessage(
            "selectionMessage",
            "Please select course, academic session, semester and date."
        );
        return;
    }

    const button = document.getElementById("loadStudentsBtn");

    button.disabled = true;
    button.textContent = "Loading...";

    try {
        const params = new URLSearchParams({
            course_id: courseId,
            academic_session: academicSession,
            semester: semester
        });

        registeredStudents = await apiRequest(
            `${API}/course-students?${params.toString()}`
        );

        const tbody =
            document.getElementById("studentAttendanceBody");

        tbody.innerHTML = "";

        if (registeredStudents.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5">
                        No registered students found for this course.
                    </td>
                </tr>
            `;

            document.getElementById("studentListSection").style.display =
                "block";

            showMessage(
                "selectionMessage",
                "No registered students found."
            );

            return;
        }

        registeredStudents.forEach((student, index) => {
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${index + 1}</td>

                <td>
                    ${escapeHTML(student.registration_number)}
                </td>

                <td>
                    ${escapeHTML(student.full_name)}
                </td>

                <td>
                    <select
                        class="attendance-status"
                        data-student-id="${student.student_id}"
                    >
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                        <option value="excused">Excused</option>
                    </select>
                </td>

                <td>
                    <input
                        type="text"
                        class="student-remarks"
                        data-student-id="${student.student_id}"
                        placeholder="Optional remarks"
                    >
                </td>
            `;

            tbody.appendChild(row);
        });

        document.getElementById("studentListSection").style.display =
            "block";

        showMessage(
            "selectionMessage",
            `${registeredStudents.length} registered student(s) loaded successfully.`,
            true
        );

        showMessage("saveMessage", "");

    } catch (error) {
        showMessage("selectionMessage", error.message);
    } finally {
        button.disabled = false;
        button.textContent = "Load Registered Students";
    }
}


// ==========================================
// SAVE ATTENDANCE
// ==========================================

async function saveAttendance() {
    if (registeredStudents.length === 0) {
        showMessage(
            "saveMessage",
            "Load registered students first."
        );
        return;
    }

    const courseId =
        Number(document.getElementById("courseSelect").value);

    const academicSession =
        document.getElementById("academicSession").value.trim();

    const semester =
        document.getElementById("semester").value;

    const attendanceDate =
        document.getElementById("attendanceDate").value;

    if (!courseId || !academicSession || !semester || !attendanceDate) {
        showMessage(
            "saveMessage",
            "Please complete all attendance details."
        );
        return;
    }

    const button = document.getElementById("saveAttendanceBtn");

    button.disabled = true;
    button.textContent = "Saving Attendance...";

    let saved = 0;
    let failed = 0;
    const errors = [];

    try {
        for (const student of registeredStudents) {
            const statusSelect = document.querySelector(
                `.attendance-status[data-student-id="${student.student_id}"]`
            );

            const remarksInput = document.querySelector(
                `.student-remarks[data-student-id="${student.student_id}"]`
            );

            const payload = {
                student_id: student.student_id,
                course_id: courseId,
                academic_session: academicSession,
                semester: semester,
                attendance_date: attendanceDate,
                status: statusSelect.value,
                remarks: remarksInput.value.trim() || null
            };

            try {
                await apiRequest(`${API}/`, {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

                saved++;

            } catch (error) {
                failed++;

                errors.push(
                    `${student.registration_number}: ${error.message}`
                );
            }
        }

        if (saved > 0) {
            showMessage(
                "saveMessage",
                `${saved} attendance record(s) saved successfully. ${failed} failed.`,
                true
            );

            await loadHistory();
        } else {
            showMessage(
                "saveMessage",
                `No attendance records saved. ${failed} failed.`
            );
        }

        if (errors.length > 0) {
            console.warn("Attendance errors:", errors);

            showMessage(
                "selectionMessage",
                errors.slice(0, 5).join(" | ")
            );
        }

    } finally {
        button.disabled = false;
        button.textContent = "Save Attendance";
    }
}


// ==========================================
// LOAD ATTENDANCE HISTORY
// ==========================================

async function loadHistory() {
    const academicSession =
        document.getElementById("historySession").value.trim();

    const semester =
        document.getElementById("historySemester").value;

    const courseId =
        document.getElementById("historyCourse").value;

    const params = new URLSearchParams();

    if (academicSession) {
        params.append("academic_session", academicSession);
    }

    if (semester) {
        params.append("semester", semester);
    }

    if (courseId) {
        params.append("course_id", courseId);
    }

    const button = document.getElementById("loadHistoryBtn");

    button.disabled = true;
    button.textContent = "Loading History...";

    try {
        const records = await apiRequest(
            `${API}/?${params.toString()}`
        );

        displayHistory(records);
        updateSummary(records);

        showMessage(
            "historyMessage",
            `${records.length} attendance record(s) loaded.`,
            true
        );

    } catch (error) {
        showMessage("historyMessage", error.message);
    } finally {
        button.disabled = false;
        button.textContent = "Load Attendance History";
    }
}


// ==========================================
// DISPLAY ATTENDANCE HISTORY
// ==========================================

function displayHistory(records) {
    const tbody =
        document.getElementById("attendanceHistoryBody");

    tbody.innerHTML = "";

    if (!records.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8">
                    No attendance records found.
                </td>
            </tr>
        `;
        return;
    }

    records.forEach((record, index) => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${escapeHTML(record.student_id)}</td>
            <td>${escapeHTML(record.course_id)}</td>
            <td>${escapeHTML(record.attendance_date)}</td>
            <td>${escapeHTML(record.academic_session)}</td>
            <td>${escapeHTML(record.semester)}</td>
            <td>${escapeHTML(record.status)}</td>
            <td>${escapeHTML(record.remarks || "---")}</td>
        `;

        tbody.appendChild(row);
    });
}


// ==========================================
// UPDATE DASHBOARD SUMMARY
// ==========================================

function updateSummary(records) {
    const total = records.length;

    const present = records.filter(
        item => item.status === "present"
    ).length;

    const absent = records.filter(
        item => item.status === "absent"
    ).length;

    const late = records.filter(
        item => item.status === "late"
    ).length;

    const excused = records.filter(
        item => item.status === "excused"
    ).length;

    document.getElementById("totalRecords").textContent = total;
    document.getElementById("presentCount").textContent = present;
    document.getElementById("absentCount").textContent = absent;
    document.getElementById("lateCount").textContent = late;
    document.getElementById("excusedCount").textContent = excused;
}


// ==========================================
// EVENT LISTENERS
// ==========================================

document.getElementById("loadStudentsBtn")
    .addEventListener("click", loadStudents);

document.getElementById("saveAttendanceBtn")
    .addEventListener("click", saveAttendance);

document.getElementById("loadHistoryBtn")
    .addEventListener("click", loadHistory);


// ==========================================
// INITIALIZE
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    setTodayDate();
    loadCourses();
});
