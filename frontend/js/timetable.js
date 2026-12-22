"use strict";

// ==========================================
// AUMCHST TIMETABLE MANAGEMENT
// ADMIN + LECTURER
// ==========================================

const API = "/timetable";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");
const LECTURER_TOKEN = sessionStorage.getItem("aum_lecturer_token");

const IS_ADMIN = Boolean(ADMIN_TOKEN);
const IS_LECTURER = !IS_ADMIN && Boolean(LECTURER_TOKEN);
const TOKEN = ADMIN_TOKEN || LECTURER_TOKEN;

const form = document.getElementById("timetable-form");
const formCard = form.closest(".timetable-card");
const message = document.getElementById("timetable-message");
const tableBody = document.getElementById("timetable-body");
const saveButton = document.getElementById("save-button");
const cancelButton = document.getElementById("cancel-edit");

let editingId = null;
let courseNames = {};
let departmentNames = {};
let lecturerNames = {};

function getHeaders(json = false) {
    const headers = {};

    if (TOKEN) {
        headers.Authorization = `Bearer ${TOKEN}`;
    }

    if (json) {
        headers["Content-Type"] = "application/json";
    }

    return headers;
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...getHeaders(options.body !== undefined),
            ...(options.headers || {})
        }
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.detail || `Request failed (${response.status})`
        );
    }

    return data;
}

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "#087443" : "#c62828";
}

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}

// ==========================================
// ROLE-BASED PAGE DISPLAY
// ==========================================

function configurePage() {
    const backLink = document.querySelector(".back-link");
    const actionHeader = document.querySelector(
        ".timetable-table thead th:last-child"
    );

    if (IS_LECTURER) {
        formCard.style.display = "none";

        if (actionHeader) {
            actionHeader.style.display = "none";
        }

        backLink.href = "/lecturer-portal-page";
        backLink.textContent = "← Back to Lecturer Portal";

        document.querySelector(
            ".timetable-table"
        ).classList.add("lecturer-view");

    } else if (!IS_ADMIN) {
        formCard.style.display = "none";
        backLink.href = "/lecturer-portal-page";
        showMessage("Please login through the Admin or Lecturer Portal.");
    }
}

// ==========================================
// LOAD COURSE NAMES
// ==========================================

async function loadCourses() {
    const courses = await apiRequest("/courses/");

    courses.forEach(course => {
        courseNames[course.id] = course.course_code
            ? `${course.course_code} - ${course.course_name}`
            : course.course_name;
    });

    if (IS_ADMIN) {
        const select = document.getElementById("course_id");
        select.innerHTML = '<option value="">Select Course</option>';

        courses.forEach(course => {
            select.innerHTML += `
                <option value="${course.id}">
                    ${escapeHTML(courseNames[course.id])}
                </option>
            `;
        });
    }
}

// ==========================================
// LOAD DEPARTMENTS
// ==========================================

async function loadDepartments() {
    const departments = await apiRequest("/departments/");

    const select = document.getElementById("department_id");
    const filter = document.getElementById("filter-department");

    if (IS_ADMIN) {
        select.innerHTML = '<option value="">Select Department</option>';
    }

    filter.innerHTML = '<option value="">All Departments</option>';

    departments.forEach(department => {
        departmentNames[department.id] = department.name;

        if (IS_ADMIN) {
            select.innerHTML += `
                <option value="${department.id}">
                    ${escapeHTML(department.name)}
                </option>
            `;
        }

        filter.innerHTML += `
            <option value="${department.id}">
                ${escapeHTML(department.name)}
            </option>
        `;
    });
}

// ==========================================
// LOAD LECTURERS - ADMIN ONLY
// ==========================================

async function loadLecturers() {
    if (!IS_ADMIN) return;

    const select = document.getElementById("lecturer_id");
    select.innerHTML = '<option value="">Select Lecturer</option>';

    const lecturers = await apiRequest("/lecturers/");

    lecturers.forEach(lecturer => {
        lecturerNames[lecturer.id] = lecturer.full_name;

        select.innerHTML += `
            <option value="${lecturer.id}">
                ${escapeHTML(lecturer.full_name)}
            </option>
        `;
    });
}

// ==========================================
// FORM MANAGEMENT
// ==========================================

function resetForm() {
    form.reset();
    editingId = null;

    document.getElementById("form-title").textContent =
        "Create Class Timetable";

    saveButton.textContent = "Save Timetable";
    cancelButton.hidden = true;

    showMessage("");
}

function getFormData() {
    return {
        course_id: Number(document.getElementById("course_id").value),
        lecturer_id: Number(document.getElementById("lecturer_id").value),
        department_id: Number(document.getElementById("department_id").value),
        academic_session: document.getElementById("academic_session").value.trim(),
        semester: document.getElementById("semester").value,
        day_of_week: document.getElementById("day_of_week").value,
        start_time: document.getElementById("start_time").value,
        end_time: document.getElementById("end_time").value,
        classroom: document.getElementById("classroom").value.trim()
    };
}

// ==========================================
// SAVE / UPDATE - ADMIN ONLY
// ==========================================

if (IS_ADMIN) {
    form.addEventListener("submit", async event => {
        event.preventDefault();

        const data = getFormData();

        if (
            !data.course_id ||
            !data.lecturer_id ||
            !data.department_id
        ) {
            showMessage("Please select course, lecturer and department.");
            return;
        }

        if (data.start_time >= data.end_time) {
            showMessage("End time must be later than start time.");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            const url = editingId
                ? `${API}/${editingId}`
                : `${API}/`;

            const result = await apiRequest(url, {
                method: editingId ? "PUT" : "POST",
                body: JSON.stringify(data)
            });

            showMessage(result.message || "Timetable saved successfully.", true);

            resetForm();
            await loadTimetable();

        } catch (error) {
            showMessage(error.message);
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = editingId
                ? "Update Timetable"
                : "Save Timetable";
        }
    });
}

cancelButton.addEventListener("click", resetForm);

// ==========================================
// LOAD TIMETABLE RECORDS
// ==========================================

async function loadTimetable() {
    tableBody.innerHTML = `
        <tr><td colspan="9">Loading timetable...</td></tr>
    `;

    try {
        const params = new URLSearchParams();

        const session = document.getElementById("filter-session").value.trim();
        const semester = document.getElementById("filter-semester").value;
        const department = document.getElementById("filter-department").value;

        if (session) params.set("academic_session", session);
        if (semester) params.set("semester", semester);
        if (department) params.set("department_id", department);

        const records = await apiRequest(
            `${API}/?${params.toString()}`
        );

        if (!records.length) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="9">No timetable records found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = records.map(record => {
            const course = courseNames[record.course_id] ||
                `Course ${record.course_id}`;

            const lecturer = IS_LECTURER
                ? "Your Class"
                : lecturerNames[record.lecturer_id] ||
                  `Lecturer ${record.lecturer_id}`;

            const department = departmentNames[record.department_id] ||
                `Department ${record.department_id}`;

            const actions = IS_ADMIN ? `
                <td>
                    <button class="action-button edit-button"
                        onclick="editTimetable(${record.id})">
                        Edit
                    </button>
                    <button class="action-button delete-button"
                        onclick="deleteTimetable(${record.id})">
                        Delete
                    </button>
                </td>
            ` : "";

            return `
                <tr>
                    <td>${escapeHTML(course)}</td>
                    <td>${escapeHTML(lecturer)}</td>
                    <td>${escapeHTML(department)}</td>
                    <td>${escapeHTML(record.academic_session)}</td>
                    <td>${escapeHTML(record.semester)}</td>
                    <td>${escapeHTML(record.day_of_week)}</td>
                    <td>${escapeHTML(record.start_time)} - ${escapeHTML(record.end_time)}</td>
                    <td>${escapeHTML(record.classroom)}</td>
                    ${actions}
                </tr>
            `;
        }).join("");

    } catch (error) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9">${escapeHTML(error.message)}</td>
            </tr>
        `;
    }
}

// ==========================================
// EDIT TIMETABLE - ADMIN ONLY
// ==========================================

async function editTimetable(id) {
    if (!IS_ADMIN) return;

    try {
        const record = await apiRequest(`${API}/${id}`);

        document.getElementById("course_id").value = record.course_id;
        document.getElementById("lecturer_id").value = record.lecturer_id;
        document.getElementById("department_id").value = record.department_id;
        document.getElementById("academic_session").value = record.academic_session;
        document.getElementById("semester").value = record.semester;
        document.getElementById("day_of_week").value = record.day_of_week;
        document.getElementById("start_time").value = record.start_time;
        document.getElementById("end_time").value = record.end_time;
        document.getElementById("classroom").value = record.classroom;

        editingId = id;

        document.getElementById("form-title").textContent =
            "Update Class Timetable";

        saveButton.textContent = "Update Timetable";
        cancelButton.hidden = false;

        formCard.scrollIntoView({behavior: "smooth"});

    } catch (error) {
        showMessage(error.message);
    }
}

// ==========================================
// DELETE TIMETABLE - ADMIN ONLY
// ==========================================

async function deleteTimetable(id) {
    if (!IS_ADMIN) return;

    if (!confirm("Are you sure you want to delete this timetable?")) {
        return;
    }

    try {
        const result = await apiRequest(`${API}/${id}`, {
            method: "DELETE"
        });

        showMessage(result.message || "Timetable deleted successfully.", true);
        await loadTimetable();

    } catch (error) {
        showMessage(error.message);
    }
}

// ==========================================
// FILTERS
// ==========================================

document.getElementById("filter-button").addEventListener(
    "click",
    loadTimetable
);

// ==========================================
// INITIALIZE
// ==========================================

async function initializeTimetable() {
    if (!TOKEN) {
        showMessage("Please login before accessing the timetable.");
        tableBody.innerHTML = `
            <tr><td colspan="9">Login required.</td></tr>
        `;
        return;
    }

    configurePage();

    try {
        await Promise.all([
            loadCourses(),
            loadDepartments(),
            loadLecturers()
        ]);

        await loadTimetable();

    } catch (error) {
        showMessage(error.message);
    }
}

window.editTimetable = editTimetable;
window.deleteTimetable = deleteTimetable;

initializeTimetable();
