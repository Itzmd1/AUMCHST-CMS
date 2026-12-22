
const API = "/courses";
const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("course-form");
const table = document.getElementById("courses-table");
const message = document.getElementById("course-message");

const departmentSelect = document.getElementById("department_id");
const programmeSelect = document.getElementById("programme_id");
const levelSelect = document.getElementById("level_id");

let courses = [];
let departments = [];
let programmes = [];
let levels = [];
let editingId = null;

function headers() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    };
}

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "green" : "red";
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

async function fetchJSON(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.detail || "Request failed");
    }

    return data;
}

async function loadDepartments() {
    departments = await fetchJSON("/departments/");

    departmentSelect.innerHTML =
        '<option value="">Select Department</option>';

    departments.forEach(department => {
        const option = document.createElement("option");
        option.value = department.id;
        option.textContent = department.name;
        departmentSelect.appendChild(option);
    });
}

async function loadProgrammes(departmentId, selectedId = "") {
    programmes = await fetchJSON("/programmes/");

    const filtered = programmes.filter(
        item => Number(item.department_id) === Number(departmentId)
    );

    programmeSelect.innerHTML =
        '<option value="">Select Programme</option>';

    filtered.forEach(programme => {
        const option = document.createElement("option");
        option.value = programme.id;
        option.textContent = programme.programme_name;
        programmeSelect.appendChild(option);
    });

    programmeSelect.disabled = filtered.length === 0;

    if (selectedId) {
        programmeSelect.value = String(selectedId);
    }
}

async function loadLevels(programmeId, selectedId = "") {
    if (!programmeId) {
        levels = [];
        levelSelect.innerHTML =
            '<option value="">Select Level</option>';
        levelSelect.disabled = true;
        return;
    }

    levels = await fetchJSON(
        `/levels/?programme_id=${encodeURIComponent(programmeId)}`
    );

    levelSelect.innerHTML =
        '<option value="">Select Level</option>';

    levels.forEach(level => {
        const option = document.createElement("option");
        option.value = level.id;
        option.textContent = level.level_name;
        levelSelect.appendChild(option);
    });

    levelSelect.disabled = levels.length === 0;

    if (selectedId) {
        levelSelect.value = String(selectedId);
    }
}

async function loadCourses() {
    if (!token) {
        showMessage("Please login through Admin Portal first.");
        return;
    }

    try {
        courses = await fetchJSON(`${API}/admin/all`, {
            headers: headers()
        });

        renderCourses();
    } catch (error) {
        showMessage(error.message);
    }
}

function renderCourses() {
    const search = document.getElementById("course-search")
        .value.trim().toLowerCase();

    const filtered = courses.filter(course => {
        const searchable = [
            course.course_name,
            course.course_code,
            course.department_name,
            course.programme_name,
            course.level_name
        ].join(" ").toLowerCase();

        return searchable.includes(search);
    });

    table.innerHTML = "";

    if (!filtered.length) {
        table.innerHTML =
            '<tr><td colspan="8">No courses found.</td></tr>';
    }

    filtered.forEach(course => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(course.course_code)}</td>
            <td>${escapeHTML(course.course_name)}</td>
            <td>${escapeHTML(course.department_name || "Unknown")}</td>
            <td>${escapeHTML(course.programme_name || "Not assigned")}</td>
            <td>${escapeHTML(course.level_name || "Not assigned")}</td>
            <td>${escapeHTML(course.duration)}</td>
            <td>${course.is_active ? "Active" : "Inactive"}</td>
            <td>
                <button type="button" data-action="edit"
                    data-id="${course.id}">Edit</button>

                <button type="button" data-action="status"
                    data-id="${course.id}">
                    ${course.is_active ? "Deactivate" : "Activate"}
                </button>
            </td>
        `;

        table.appendChild(row);
    });

    document.getElementById("total-courses").textContent =
        courses.length;

    document.getElementById("active-courses").textContent =
        courses.filter(item => item.is_active).length;

    document.getElementById("inactive-courses").textContent =
        courses.filter(item => !item.is_active).length;
}

function resetForm() {
    form.reset();
    editingId = null;

    programmeSelect.innerHTML =
        '<option value="">Select Programme</option>';
    programmeSelect.disabled = true;

    levelSelect.innerHTML =
        '<option value="">Select Level</option>';
    levelSelect.disabled = true;

    document.getElementById("form-title").textContent =
        "Register New Course";

    document.getElementById("save-button").textContent =
        "Register Course";

    document.getElementById("cancel-edit").hidden = true;

    document.getElementById("hierarchy-help").textContent =
        "Select a department, programme and level for a new course.";

    showMessage("");
}

departmentSelect.addEventListener("change", async () => {
    try {
        await loadProgrammes(departmentSelect.value);
        await loadLevels("");
    } catch (error) {
        showMessage(error.message);
    }
});

programmeSelect.addEventListener("change", async () => {
    try {
        await loadLevels(programmeSelect.value);
    } catch (error) {
        showMessage(error.message);
    }
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!token) {
        showMessage("Please login through Admin Portal first.");
        return;
    }

    const data = {
        course_name: document.getElementById("course_name").value.trim(),
        course_code: document.getElementById("course_code").value.trim(),
        department_id: Number(departmentSelect.value),
        duration: document.getElementById("duration").value.trim(),
        description: document.getElementById("description").value.trim()
    };

    const programmeId = programmeSelect.value;
    const levelId = levelSelect.value;

    if (programmeId) {
        data.programme_id = Number(programmeId);
    }

    if (levelId) {
        data.level_id = Number(levelId);
    }

    if (!editingId && (!programmeId || !levelId)) {
        showMessage("Select a programme and level for the new course.");
        return;
    }

    if (Boolean(programmeId) !== Boolean(levelId)) {
        showMessage("Select both programme and level, or leave both unassigned.");
        return;
    }

    const url = editingId
        ? `${API}/${editingId}`
        : `${API}/register`;

    try {
        const result = await fetchJSON(url, {
            method: editingId ? "PUT" : "POST",
            headers: headers(),
            body: JSON.stringify(data)
        });

        showMessage(result.message, true);
        resetForm();
        await loadCourses();

    } catch (error) {
        showMessage(error.message);
    }
});

table.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;

    const id = Number(button.dataset.id);
    const action = button.dataset.action;

    const course = courses.find(item => item.id === id);
    if (!course) return;

    if (action === "edit") {
        try {
            editingId = id;

            document.getElementById("course_name").value =
                course.course_name;

            document.getElementById("course_code").value =
                course.course_code;

            document.getElementById("duration").value =
                course.duration;

            document.getElementById("description").value =
                course.description || "";

            departmentSelect.value = String(course.department_id);

            await loadProgrammes(
                course.department_id,
                course.programme_id
            );

            await loadLevels(
                course.programme_id,
                course.level_id
            );

            document.getElementById("form-title").textContent =
                "Edit Course";

            document.getElementById("save-button").textContent =
                "Save Changes";

            document.getElementById("cancel-edit").hidden = false;

            document.getElementById("hierarchy-help").textContent =
                course.programme_id
                    ? "Update the course hierarchy if required."
                    : "This is a legacy course. Its programme and level remain unassigned unless you select both.";

            window.scrollTo({ top: 0, behavior: "smooth" });

        } catch (error) {
            showMessage(error.message);
        }
    }

    if (action === "status") {
        const newStatus = !course.is_active;

        if (!confirm(
            `Are you sure you want to ${
                newStatus ? "activate" : "deactivate"
            } this course?`
        )) return;

        try {
            const result = await fetchJSON(
                `${API}/${id}/status?is_active=${newStatus}`,
                {
                    method: "PATCH",
                    headers: headers()
                }
            );

            showMessage(result.message, true);
            await loadCourses();

        } catch (error) {
            showMessage(error.message);
        }
    }
});

document.getElementById("cancel-edit").addEventListener(
    "click",
    resetForm
);

document.getElementById("course-search").addEventListener(
    "input",
    renderCourses
);

document.getElementById("refresh-courses").addEventListener(
    "click",
    async () => {
        try {
            await loadDepartments();
            await loadCourses();
            showMessage("Courses refreshed successfully.", true);
        } catch (error) {
            showMessage(error.message);
        }
    }
);

async function initialize() {
    try {
        await loadDepartments();
        await loadCourses();
    } catch (error) {
        showMessage(error.message);
    }
}

initialize();
