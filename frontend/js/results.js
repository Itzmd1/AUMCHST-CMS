"use strict";

// ==========================================
// AUMCHST EXAMINATION & RESULTS MANAGEMENT
// ==========================================

const RESULTS_API = "/results";
const STUDENTS_API = "/student-management";
const COURSES_API = "/courses";

const token =
    sessionStorage.getItem("aum_admin_token") ||
    sessionStorage.getItem("aum_lecturer_token");

const studentSelect = document.getElementById("student-id");
const courseSelect = document.getElementById("course-id");
const resultForm = document.getElementById("result-form");

const resultMessage = document.getElementById("result-message");
const recordsMessage = document.getElementById("records-message");
const tableBody = document.getElementById("results-table-body");

const caInput = document.getElementById("ca-score");
const examInput = document.getElementById("examination-score");
const totalPreview = document.getElementById("total-preview");

let students = [];
let courses = [];
let results = [];


// ==========================================
// AUTHENTICATION
// ==========================================

function authHeaders() {
    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}


// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(url, options = {}) {

    const response = await fetch(url, {
        ...options,
        headers: {
            ...authHeaders(),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || "Request failed"
        );
    }

    return data;
}


// ==========================================
// LOAD STUDENTS
// ==========================================

async function loadStudents() {

    try {

        students = await apiRequest(`${STUDENTS_API}/`);

        studentSelect.innerHTML =
            '<option value="">Select Student</option>';

        students.forEach(student => {

            const option = document.createElement("option");

            option.value = student.id;

            option.textContent =
                `${student.registration_number || ""} - ${student.full_name}`;

            studentSelect.appendChild(option);

        });

    } catch (error) {

        resultMessage.textContent =
            "Unable to load students: " + error.message;

    }
}


// ==========================================
// LOAD COURSES
// ==========================================

async function loadCourses() {

    try {

        courses = await apiRequest(`${COURSES_API}/`);

        courseSelect.innerHTML =
            '<option value="">Select Course</option>';

        courses.forEach(course => {

            const option = document.createElement("option");

            option.value = course.id;

            option.textContent =
                `${course.course_code || ""} - ${course.course_name}`;

            courseSelect.appendChild(option);

        });

    } catch (error) {

        resultMessage.textContent =
            "Unable to load courses: " + error.message;

    }
}


// ==========================================
// SCORE PREVIEW
// ==========================================

function updateTotalPreview() {

    const ca = Number(caInput.value) || 0;
    const exam = Number(examInput.value) || 0;

    totalPreview.value = `${(ca + exam).toFixed(2)} / 100`;

}

caInput.addEventListener("input", updateTotalPreview);
examInput.addEventListener("input", updateTotalPreview);


// ==========================================
// CALCULATE GRADE
// ==========================================

function calculateGrade(total) {

    if (total >= 70) return "A";
    if (total >= 60) return "B";
    if (total >= 50) return "C";
    if (total >= 45) return "D";

    return "F";
}


// ==========================================
// SAVE RESULT
// ==========================================

resultForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    resultMessage.textContent = "Saving result...";

    const payload = {
        student_id: Number(studentSelect.value),
        course_id: Number(courseSelect.value),

        academic_session:
            document.getElementById("academic-session").value.trim(),

        semester:
            document.getElementById("semester").value,

        ca_score: Number(caInput.value),

        examination_score: Number(examInput.value)
    };

    if (!payload.student_id || !payload.course_id) {

        resultMessage.textContent =
            "Please select a student and course.";

        return;
    }

    if (
        payload.ca_score < 0 ||
        payload.ca_score > 30 ||
        payload.examination_score < 0 ||
        payload.examination_score > 70
    ) {

        resultMessage.textContent =
            "Invalid score. CA must be 0–30 and Exam 0–70.";

        return;
    }

    try {

        await apiRequest(`${RESULTS_API}/`, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        resultMessage.textContent =
            "Student result saved successfully.";

        resultMessage.style.color = "green";

        resultForm.reset();

        updateTotalPreview();

        await loadResults();

    } catch (error) {

        resultMessage.textContent = error.message;
        resultMessage.style.color = "red";

    }

});


// ==========================================
// GET STUDENT NAME
// ==========================================

function getStudentName(studentId) {

    const student = students.find(
        s => Number(s.id) === Number(studentId)
    );

    return student
        ? `${student.registration_number || ""} - ${student.full_name}`
        : `Student ID: ${studentId}`;

}


// ==========================================
// GET COURSE NAME
// ==========================================

function getCourseName(courseId) {

    const course = courses.find(
        c => Number(c.id) === Number(courseId)
    );

    return course
        ? `${course.course_code || ""} - ${course.course_name}`
        : `Course ID: ${courseId}`;

}


// ==========================================
// DISPLAY RESULTS
// ==========================================

function displayResults(data) {

    tableBody.innerHTML = "";

    if (!data.length) {

        tableBody.innerHTML = `
            <tr>
                <td colspan="9">No results found.</td>
            </tr>
        `;

        return;
    }

    data.forEach(result => {

        const row = document.createElement("tr");

        const values = [
            getStudentName(result.student_id),
            getCourseName(result.course_id),
            result.academic_session,
            result.semester,
            result.ca_score,
            result.examination_score,
            result.total_score,
            result.grade,
            result.remark
        ];

        values.forEach((value, index) => {

            const cell = document.createElement("td");

            cell.textContent = value ?? "---";

            if (index === 7 && result.grade === "A") {
                cell.className = "grade-A";
            }

            if (index === 7 && result.grade === "F") {
                cell.className = "grade-F";
            }

            row.appendChild(cell);

        });

        tableBody.appendChild(row);

    });

}


// ==========================================
// LOAD ALL RESULTS
// ==========================================

async function loadResults() {

    recordsMessage.textContent = "Loading results...";

    try {

        results = await apiRequest(`${RESULTS_API}/`);

        const session =
            document.getElementById("session-filter").value.trim();

        const semester =
            document.getElementById("semester-filter").value;

        let filtered = results;

        if (session) {

            filtered = filtered.filter(result =>
                result.academic_session.toLowerCase()
                    .includes(session.toLowerCase())
            );

        }

        if (semester) {

            filtered = filtered.filter(result =>
                result.semester === semester
            );

        }

        displayResults(filtered);

        recordsMessage.textContent =
            `${filtered.length} result record(s) displayed.`;

    } catch (error) {

        recordsMessage.textContent =
            "Unable to load results: " + error.message;

    }

}


// ==========================================
// LOAD BUTTON
// ==========================================

document.getElementById("load-results-button")
    .addEventListener("click", loadResults);


// ==========================================
// INITIALIZE PAGE
// ==========================================

async function initializeResultsPage() {

    if (!token) {

        resultMessage.textContent =
            "Please log in as an administrator.";

        resultMessage.style.color = "red";

        return;
    }

    await Promise.all([
        loadStudents(),
        loadCourses()
    ]);

    await loadResults();

}

initializeResultsPage();
