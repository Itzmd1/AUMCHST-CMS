"use strict";

// ==========================================
// AUMCHST LECTURER PORTAL
// ==========================================

const LECTURER_API = "/lecturer-portal";
const LECTURER_TOKEN_KEY = "aum_lecturer_token";

const $ = id => document.getElementById(id);

const loginSection = $("lecturerLogin");
const dashboardSection = $("lecturerDashboard");
const loginForm = $("lecturerLoginForm");
const loginButton = $("loginButton");
const messageBox = $("portalMessage");

function showMessage(message, type = "error") {
    messageBox.textContent = message;
    messageBox.className = `portal-message portal-${type}`;
    messageBox.style.display = "block";
}

function hideMessage() {
    messageBox.style.display = "none";
}

function getToken() {
    return sessionStorage.getItem(LECTURER_TOKEN_KEY);
}

async function lecturerRequest(endpoint, options = {}) {
    const token = getToken();

    const headers = {
        ...(options.headers || {})
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(
        `${LECTURER_API}${endpoint}`,
        {
            ...options,
            headers
        }
    );

    let result = {};

    try {
        result = await response.json();
    } catch {
        result = {};
    }

    if (!response.ok) {
        throw new Error(
            result.detail || "Request failed. Please try again."
        );
    }

    return result;
}


// ==========================================
// LOGIN
// ==========================================

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    hideMessage();

    const email = $("lecturerEmail").value.trim();
    const password = $("lecturerPassword").value;

    if (!email || !password) {
        showMessage("Enter your email and password.");
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {
        const result = await lecturerRequest("/login", {
            method: "POST",
            body: JSON.stringify({
                email,
                password
            })
        });

        if (!result.access_token) {
            throw new Error("Login token was not returned.");
        }

        sessionStorage.setItem(
            LECTURER_TOKEN_KEY,
            result.access_token
        );

        await loadLecturerProfile();

        showMessage(
            "Login successful. Welcome to your portal.",
            "success"
        );

    } catch (error) {
        sessionStorage.removeItem(LECTURER_TOKEN_KEY);
        showMessage(error.message);

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Login to Portal";
    }
});


// ==========================================
// LOAD LECTURER PROFILE
// ==========================================

async function loadLecturerProfile() {
    const profile = await lecturerRequest("/me");

    $("lecturerName").textContent =
        profile.full_name || "Lecturer";

    $("profileLecturerId").textContent =
        profile.lecturer_id || "-";

    $("profileName").textContent =
        profile.full_name || "-";

    $("profileEmail").textContent =
        profile.email || "-";

    $("profilePhone").textContent =
        profile.phone || "-";

    $("profileQualification").textContent =
        profile.qualification || "-";

    $("profileDepartment").textContent =
        profile.department_name || profile.department_code || profile.department_id || "-";

    $("profileSpecialization").textContent =
        profile.specialization || "-";

    loginSection.style.display = "none";
    dashboardSection.style.display = "block";
}


// ==========================================
// LECTURER STUDENT RECORDS
// ==========================================

async function loadLecturerStudents() {
    const container = $("lecturerStudentsList");
    container.textContent = "Loading student records...";

    try {
        const response = await fetch("/transcripts/lecturer/students", {
            headers: {
                Authorization: `Bearer ${getToken()}`
            }
        });

        const students = await response.json();

        if (!response.ok) {
            throw new Error(
                students.detail || "Unable to load student records."
            );
        }

        if (!Array.isArray(students) || students.length === 0) {
            container.textContent =
                "No students found in your assigned courses.";
            return;
        }

        const table = document.createElement("table");
        table.style.width = "100%";
        table.style.marginTop = "15px";

        const header = table.insertRow();

        [
            "Student Name",
            "Registration Number",
            "Courses",
            "Academic Results"
        ].forEach(label => {
            const th = document.createElement("th");
            th.textContent = label;
            header.appendChild(th);
        });

        students.forEach(student => {
            const row = table.insertRow();

            row.insertCell().textContent = student.full_name || "-";
            row.insertCell().textContent =
                student.registration_number || "-";

            const courses = row.insertCell();
            courses.textContent = Array.isArray(student.courses)
                ? student.courses.map(course =>
                    course.course_code || course.course_name
                ).join(", ")
                : "-";

            const action = row.insertCell();
            const button = document.createElement("button");

            button.type = "button";
            button.className = "portal-button";
            button.textContent = "View Results";

            button.addEventListener("click", () => {
                loadLecturerStudentResults(
                    student.student_id,
                    student.full_name,
                    student.courses || []
                );
            });

            action.appendChild(button);
        });

        const resultsContainer = document.createElement("div");
        resultsContainer.id = "lecturerStudentResults";
        resultsContainer.style.marginTop = "20px";

        container.replaceChildren(table, resultsContainer);

    } catch (error) {
        container.textContent = error.message;
    }
}


// ==========================================
// LECTURER STUDENT RESULTS
// ==========================================

async function loadLecturerStudentResults(studentId, studentName, courses) {
    const container = $("lecturerStudentResults");

    if (!container) {
        return;
    }

    container.textContent = `Loading results for ${studentName}...`;

    try {
        const response = await fetch(
            `/results/student/${encodeURIComponent(studentId)}`,
            {
                headers: {
                    Authorization: `Bearer ${getToken()}`
                }
            }
        );

        const results = await response.json();

        if (!response.ok) {
            throw new Error(
                results.detail || "Unable to load student results."
            );
        }

        const heading = document.createElement("h3");
        heading.textContent = `Academic Results: ${studentName}`;

        if (!Array.isArray(results) || results.length === 0) {
            container.replaceChildren(
                heading,
                document.createTextNode(
                    "No results are available for this student in your assigned courses."
                )
            );
            return;
        }

        const courseNames = new Map(
            courses.map(course => [
                course.course_id,
                course.course_code || course.course_name || "-"
            ])
        );

        const table = document.createElement("table");
        table.style.width = "100%";

        const header = table.insertRow();

        [
            "Course",
            "Session",
            "Semester",
            "CA",
            "Examination",
            "Total",
            "Grade",
            "Remark"
        ].forEach(label => {
            const th = document.createElement("th");
            th.textContent = label;
            header.appendChild(th);
        });

        results.forEach(result => {
            const row = table.insertRow();

            [
                courseNames.get(result.course_id) || `Course ${result.course_id}`,
                result.academic_session,
                result.semester,
                result.ca_score,
                result.examination_score,
                result.total_score,
                result.grade,
                result.remark
            ].forEach(value => {
                row.insertCell().textContent = value ?? "-";
            });
        });

        container.replaceChildren(heading, table);

    } catch (error) {
        container.textContent = error.message;
    }
}

// ==========================================
// LECTURER TIMETABLE
// ==========================================

async function loadLecturerTimetable() {
    const container = $("lecturerTimetableList");
    container.textContent = "Loading your timetable...";

    try {
        const response = await fetch("/timetable/", {
            headers: {
                Authorization: `Bearer ${getToken()}`
            }
        });

        const records = await response.json();

        if (!response.ok) {
            throw new Error(
                records.detail || "Unable to load your timetable."
            );
        }

        if (!Array.isArray(records) || records.length === 0) {
            container.textContent = "No timetable assignments found.";
            return;
        }

        const table = document.createElement("table");
        table.style.width = "100%";
        table.style.marginTop = "15px";

        const header = table.insertRow();

        [
            "Course",
            "Session",
            "Semester",
            "Day",
            "Start Time",
            "End Time",
            "Classroom"
        ].forEach(label => {
            const th = document.createElement("th");
            th.textContent = label;
            header.appendChild(th);
        });

        records.forEach(record => {
            const row = table.insertRow();

            [
                record.course_code || record.course_name || record.course_id,
                record.academic_session,
                record.semester,
                record.day_of_week,
                record.start_time,
                record.end_time,
                record.classroom
            ].forEach(value => {
                row.insertCell().textContent = value ?? "-";
            });
        });

        container.replaceChildren(table);

    } catch (error) {
        container.textContent = error.message;
    }
}

// ==========================================
// LOGOUT
// ==========================================

function lecturerLogout() {
    sessionStorage.removeItem(LECTURER_TOKEN_KEY);

    dashboardSection.style.display = "none";
    loginSection.style.display = "block";

    loginForm.reset();

    showMessage(
        "You have logged out successfully.",
        "success"
    );
}


// ==========================================
// RESTORE SESSION
// ==========================================

async function restoreLecturerSession() {
    if (!getToken()) {
        return;
    }

    try {
        await loadLecturerProfile();
    } catch (error) {
        sessionStorage.removeItem(LECTURER_TOKEN_KEY);

        dashboardSection.style.display = "none";
        loginSection.style.display = "block";

        showMessage(
            "Your session has expired. Please login again."
        );
    }
}


// ==========================================
// INITIALIZE
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    restoreLecturerSession();
});

window.lecturerLogout = lecturerLogout;
