const API = "/student-management";
const DEPARTMENT_API = "/departments";
const PROGRAMME_API = "/programmes";

const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("student-form");
const table = document.getElementById("students-table");
const formMessage = document.getElementById("form-message");
const listMessage = document.getElementById("list-message");
const saveButton = document.getElementById("save-button");

const departmentSelect = document.getElementById("department_id");
const programmeSelect = document.getElementById("programme_id");
const levelSelect = document.getElementById("level_id");
const photoInput = document.getElementById("photo");
const photoPreview = document.getElementById("photo-preview");

const recordDepartmentFilter = document.getElementById("filter-department");
const recordProgrammeFilter = document.getElementById("filter-programme");
const recordLevelFilter = document.getElementById("filter-level");

let recordDepartments = [];
let recordProgrammes = [];

let currentStudents = [];
let currentMode = "active";
let originalProgrammeId = null;
let originalLevelId = null;
let previewObjectUrl = null;

if (!token) {
    window.location.href = "/admin-panel";
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Authorization": `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem("aum_admin_token");
        window.location.href = "/admin-panel";
        throw new Error("Please log in again.");
    }

    if (!response.ok) {
        let message = result.detail || result.message || "Request failed.";

        if (Array.isArray(message)) {
            message = message.map(item => item.msg || "Invalid input").join(", ");
        }

        throw new Error(message);
    }

    return result;
}

function showMessage(element, message, type = "error") {
    element.textContent = message;
    element.className = `message ${type}`;
}

function clearMessage(element) {
    element.textContent = "";
    element.className = "message";
}

function setOptions(select, placeholder, items, valueField, labelField, selected = "") {
    select.replaceChildren();

    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);

    items.forEach(item => {
        const option = document.createElement("option");
        option.value = item[valueField];
        option.textContent = item[labelField];

        if (String(item[valueField]) === String(selected)) {
            option.selected = true;
        }

        select.appendChild(option);
    });
}

// DEPARTMENTS

async function loadDepartments(selectedId = "") {
    departmentSelect.disabled = true;
    departmentSelect.innerHTML =
        '<option value="">Loading departments...</option>';

    const departments = await apiRequest(`${DEPARTMENT_API}/`);

    setOptions(
        departmentSelect,
        "Select Department",
        departments,
        "id",
        "name",
        selectedId
    );

    departmentSelect.disabled = false;
}

// PROGRAMMES

async function loadProgrammes(departmentId, selectedId = "") {
    programmeSelect.disabled = true;
    levelSelect.disabled = true;

    setOptions(programmeSelect, "Select Programme", [], "id", "programme_name");
    setOptions(levelSelect, "Select Level", [], "id", "level_name");

    if (!departmentId) {
        return;
    }

    const programmes = await apiRequest(`${PROGRAMME_API}/`);

    const filtered = programmes.filter(
        programme =>
            Number(programme.department_id) === Number(departmentId)
    );

    setOptions(
        programmeSelect,
        "Select Programme",
        filtered,
        "id",
        "programme_name",
        selectedId
    );

    programmeSelect.disabled = false;

    if (selectedId) {
        await loadLevels(selectedId);
    }
}

// LEVELS

async function loadLevels(programmeId, selectedId = "") {
    levelSelect.disabled = true;

    setOptions(levelSelect, "Select Level", [], "id", "level_name");

    if (!programmeId) {
        return;
    }

    const levels = await apiRequest(
        `${API}/options/levels?programme_id=${encodeURIComponent(programmeId)}`
    );

    setOptions(
        levelSelect,
        "Select Level",
        levels,
        "id",
        "level_name",
        selectedId
    );

    levelSelect.disabled = false;
}

// STUDENT RECORD FILTER DATA

async function loadRecordFilters() {
    recordDepartments = await apiRequest(`${DEPARTMENT_API}/`);
    recordProgrammes = await apiRequest(`${PROGRAMME_API}/`);

    setOptions(
        recordDepartmentFilter,
        "All Departments",
        recordDepartments,
        "id",
        "name"
    );

    setOptions(
        recordProgrammeFilter,
        "All Programmes",
        recordProgrammes,
        "id",
        "programme_name"
    );

    recordProgrammeFilter.disabled = false;
    recordLevelFilter.disabled = true;
}

async function updateRecordProgrammeFilter() {
    const departmentId = recordDepartmentFilter.value;

    const programmes = departmentId
        ? recordProgrammes.filter(
            item => Number(item.department_id) === Number(departmentId)
        )
        : recordProgrammes;

    setOptions(
        recordProgrammeFilter,
        "All Programmes",
        programmes,
        "id",
        "programme_name"
    );

    setOptions(
        recordLevelFilter,
        "All Levels",
        [],
        "id",
        "level_name"
    );

    recordProgrammeFilter.disabled = false;
    recordLevelFilter.disabled = true;

    applyStudentFilters();
}

async function updateRecordLevelFilter() {
    const programmeId = recordProgrammeFilter.value;

    setOptions(
        recordLevelFilter,
        "All Levels",
        [],
        "id",
        "level_name"
    );

    if (!programmeId) {
        recordLevelFilter.disabled = true;
        applyStudentFilters();
        return;
    }

    const levels = await apiRequest(
        `${API}/options/levels?programme_id=${encodeURIComponent(programmeId)}`
    );

    setOptions(
        recordLevelFilter,
        "All Levels",
        levels,
        "id",
        "level_name"
    );

    recordLevelFilter.disabled = false;
    applyStudentFilters();
}

// STUDENT RECORD FILTER EVENTS

recordDepartmentFilter.addEventListener("change", () => {
    updateRecordProgrammeFilter().catch(error => {
        showMessage(listMessage, error.message);
    });
});

recordProgrammeFilter.addEventListener("change", () => {
    updateRecordLevelFilter().catch(error => {
        showMessage(listMessage, error.message);
    });
});

recordLevelFilter.addEventListener("change", applyStudentFilters);

// ACADEMIC DROPDOWN EVENTS

departmentSelect.addEventListener("change", async () => {
    clearMessage(formMessage);

    try {
        await loadProgrammes(departmentSelect.value);
        updateProgrammeChangeField();
    } catch (error) {
        showMessage(formMessage, error.message);
    }
});

programmeSelect.addEventListener("change", async () => {
    clearMessage(formMessage);

    try {
        await loadLevels(programmeSelect.value);
        updateProgrammeChangeField();
    } catch (error) {
        showMessage(formMessage, error.message);
    }
});

function updateProgrammeChangeField() {
    const reasonField = document.getElementById("change-reason-field");
    const reasonInput = document.getElementById("change_reason");

    const editing = Boolean(
        document.getElementById("student-id").value
    );

    const changed = editing &&
        originalProgrammeId !== null &&
        Number(programmeSelect.value) !== Number(originalProgrammeId);

    reasonField.classList.toggle("hidden", !changed);
    reasonInput.required = changed;

    if (!changed) {
        reasonInput.value = "";
    }
}

// PHOTO PREVIEW

function clearPhotoPreview() {
    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
    }

    photoPreview.removeAttribute("src");
    photoPreview.style.display = "none";
}

function showPhotoPreview(url) {
    clearPhotoPreview();

    if (url) {
        photoPreview.src = url;
        photoPreview.style.display = "block";
    }
}

photoInput.addEventListener("change", () => {
    clearMessage(formMessage);

    const file = photoInput.files[0];

    if (!file) {
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        photoInput.value = "";
        showMessage(
            formMessage,
            "Please select a JPG, PNG or WEBP image."
        );
        return;
    }

    if (file.size > 3 * 1024 * 1024) {
        photoInput.value = "";
        showMessage(
            formMessage,
            "Passport photograph must not exceed 3MB."
        );
        return;
    }

    previewObjectUrl = URL.createObjectURL(file);
    photoPreview.src = previewObjectUrl;
    photoPreview.style.display = "block";
});

// STUDENT COUNTS

async function loadStatistics() {
    try {
        const [active, inactive] = await Promise.all([
            apiRequest(`${API}/`),
            apiRequest(`${API}/inactive/list`)
        ]);

        document.getElementById("total-students").textContent =
            active.length + inactive.length;

        document.getElementById("active-students").textContent =
            active.length;

        document.getElementById("inactive-students").textContent =
            inactive.length;

    } catch (error) {
        console.error("Student statistics:", error.message);
    }
}

// LOAD STUDENTS

async function loadStudents(mode = "active") {
    currentMode = mode;

    listMessage.textContent = "Loading student records...";
    listMessage.className = "message";

    table.replaceChildren();

    try {
        const endpoint = mode === "active"
            ? `${API}/`
            : `${API}/inactive/list`;

        currentStudents = await apiRequest(endpoint);

        applyStudentFilters();

        await loadStatistics();

    } catch (error) {
        showMessage(listMessage, error.message);
    }
}

// DISPLAY STUDENTS

function displayStudents(students) {
    table.replaceChildren();

    if (!students.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 15;
        cell.textContent = "No student records found.";

        row.appendChild(cell);
        table.appendChild(row);
        return;
    }

    const departmentGroups = new Map();
    const unassignedStudents = [];

    students.forEach(student => {
        if (!student.programme_id || !student.department_id) {
            unassignedStudents.push(student);
            return;
        }

        const key = String(student.department_id);

        if (!departmentGroups.has(key)) {
            departmentGroups.set(key, {
                name: student.department_name || "Other Department",
                students: []
            });
        }

        departmentGroups.get(key).students.push(student);
    });

    const groups = Array.from(departmentGroups.values()).sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    if (unassignedStudents.length) {
        groups.push({
            name: "Unassigned Students",
            students: unassignedStudents
        });
    }

    let serialNumber = 0;

    groups.forEach(group => {
        const heading = document.createElement("tr");
        heading.className = "department-group";

        const headingCell = document.createElement("td");
        headingCell.colSpan = 15;
        headingCell.textContent =
            `${group.name} (${group.students.length} student(s))`;

        heading.appendChild(headingCell);
        table.appendChild(heading);

        group.students.forEach(student => {
            const index = serialNumber++;
            const row = document.createElement("tr");

        const serialCell = document.createElement("td");
        serialCell.textContent = index + 1;
        row.appendChild(serialCell);

        const photoCell = document.createElement("td");
        const image = document.createElement("img");

        image.className = "student-photo";
        image.alt = "Student passport";

        image.src = student.photo_url || "/images/default-avatar.png";
        image.onerror = () => {
            image.onerror = null;
            image.style.display = "none";
            photoCell.textContent = "No photo";
        };

        photoCell.appendChild(image);
        row.appendChild(photoCell);

        const values = [
            student.registration_number || "Pending",
            student.full_name,
            student.email,
            student.phone,
            student.date_of_birth || "-",
            student.gender,
            student.nationality,
            student.state_of_origin,
            student.department_name,
            student.programme_name || student.course,
            student.level_name
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value || "-";
            row.appendChild(cell);
        });

        const statusCell = document.createElement("td");
        statusCell.textContent = student.is_active ? "Active" : "Inactive";
        statusCell.className = student.is_active
            ? "status-active"
            : "status-inactive";

        row.appendChild(statusCell);

        const actions = document.createElement("td");
        actions.className = "action-buttons";

        if (student.is_active) {
            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.className = "primary";

            editButton.addEventListener("click", () => {
                editStudent(student.id);
            });

            const deactivateButton = document.createElement("button");
            deactivateButton.textContent = "Deactivate";
            deactivateButton.className = "danger";

            deactivateButton.addEventListener("click", () => {
                deactivateStudent(student.id);
            });

            actions.append(editButton, deactivateButton);

        } else {
            const restoreButton = document.createElement("button");
            restoreButton.textContent = "Restore";
            restoreButton.className = "primary";

            restoreButton.addEventListener("click", () => {
                restoreStudent(student.id);
            });

            actions.appendChild(restoreButton);
        }

        row.appendChild(actions);
        table.appendChild(row);
        });
    });
}

// REGISTER AND UPDATE STUDENT

form.addEventListener("submit", async event => {
    event.preventDefault();

    const id = document.getElementById("student-id").value;
    const password = document.getElementById("student-password").value;

    if (!id && password.length < 8) {
        showMessage(
            formMessage,
            "Student password must contain at least 8 characters."
        );
        return;
    }

    const programmeChanged = id &&
        Number(programmeSelect.value) !== Number(originalProgrammeId);

    const levelRequired = !id || programmeChanged ||
        originalLevelId !== null;

    if (!departmentSelect.value ||
        !programmeSelect.value ||
        (levelRequired && !levelSelect.value)) {
        showMessage(
            formMessage,
            "Please select a Department and Programme. A Level is required for new registrations and programme changes."
        );
        return;
    }

    if (id && originalProgrammeId !== null &&
        Number(programmeSelect.value) !== Number(originalProgrammeId)) {
        if (document.getElementById("change_reason").value.trim().length < 5) {
            showMessage(
                formMessage,
                "Please provide a reason of at least 5 characters for changing the programme."
            );
            return;
        }
    }

    const data = new FormData();

    const fields = [
        "full_name",
        "email",
        "phone",
        "date_of_birth",
        "gender",
        "nationality",
        "state_of_origin",
        "department_id",
        "programme_id",
        "level_id",
        "admission_year"
    ];

    fields.forEach(field => {
        data.append(
            field,
            document.getElementById(field).value.trim()
        );
    });

    data.append("password", password);

    if (id) {
        data.append(
            "change_reason",
            document.getElementById("change_reason").value.trim()
        );
    }

    if (photoInput.files[0]) {
        data.append("photo", photoInput.files[0]);
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
    clearMessage(formMessage);

    try {
        const result = await apiRequest(
            id ? `${API}/${id}` : `${API}/register`,
            {
                method: id ? "PUT" : "POST",
                body: data
            }
        );

        showMessage(
            formMessage,
            result.message || "Student saved successfully.",
            "success"
        );

        form.reset();
        resetForm();

        await loadStudents("active");

    } catch (error) {
        showMessage(formMessage, error.message);

    } finally {
        saveButton.disabled = false;

        saveButton.textContent =
            document.getElementById("student-id").value
                ? "Update Student"
                : "Register Student";
    }
});

// EDIT STUDENT

async function editStudent(id) {
    try {
        clearMessage(formMessage);

        const student = await apiRequest(`${API}/${id}`);

        document.getElementById("student-id").value = student.id;

        document.getElementById("full_name").value =
            student.full_name || "";

        document.getElementById("email").value =
            student.email || "";

        document.getElementById("phone").value =
            student.phone || "";

        document.getElementById("date_of_birth").value =
            student.date_of_birth || "";

        document.getElementById("gender").value =
            student.gender || "";

        document.getElementById("nationality").value =
            student.nationality || "";

        document.getElementById("state_of_origin").value =
            student.state_of_origin || "";

        document.getElementById("admission_year").value =
            student.registration_year || "";

        const passwordInput = document.getElementById("student-password");
        passwordInput.value = "";
        passwordInput.required = false;

        document.querySelector(
            "#student-password-field label"
        ).textContent = "New Password (optional)";

        passwordInput.placeholder =
            "Leave blank to keep the current password";

        await loadDepartments(student.department_id || "");

        await loadProgrammes(
            student.department_id,
            student.programme_id
        );

        originalProgrammeId = student.programme_id;
        originalLevelId = student.level_id ?? null;

        if (student.level_id) {
            levelSelect.value = String(student.level_id);
        }

        photoInput.value = "";
        showPhotoPreview(student.photo_url || "");

        document.getElementById("form-title").textContent =
            "Edit Student";

        saveButton.textContent = "Update Student";

        document.getElementById("cancel-edit").classList.remove("hidden");

        updateProgrammeChangeField();

        showMessage(
            formMessage,
            "Student information loaded. You can now make changes.",
            "success"
        );

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });

    } catch (error) {
        showMessage(formMessage, error.message);
    }
}

// RESET FORM

function resetForm() {
    document.getElementById("student-id").value = "";

    const passwordInput = document.getElementById("student-password");
    passwordInput.value = "";
    passwordInput.required = true;
    passwordInput.placeholder = "Enter at least 8 characters";

    document.querySelector(
        "#student-password-field label"
    ).textContent = "Student Portal Password *";

    originalProgrammeId = null;
    originalLevelId = null;

    document.getElementById("form-title").textContent =
        "Register New Student";

    saveButton.textContent = "Register Student";

    document.getElementById("cancel-edit").classList.add("hidden");

    document.getElementById("change-reason-field").classList.add("hidden");
    document.getElementById("change_reason").required = false;
    document.getElementById("change_reason").value = "";

    photoInput.value = "";
    clearPhotoPreview();

    setOptions(
        departmentSelect,
        "Select Department",
        [],
        "id",
        "name"
    );

    setOptions(
        programmeSelect,
        "Select Programme",
        [],
        "id",
        "programme_name"
    );

    setOptions(
        levelSelect,
        "Select Level",
        [],
        "id",
        "level_name"
    );

    programmeSelect.disabled = true;
    levelSelect.disabled = true;

    loadDepartments().catch(error => {
        showMessage(formMessage, error.message);
    });
}

// CANCEL EDIT

document.getElementById("cancel-edit").addEventListener("click", () => {
    form.reset();
    resetForm();
    clearMessage(formMessage);
});

// DEACTIVATE STUDENT

async function deactivateStudent(id) {
    if (!confirm("Are you sure you want to deactivate this student?")) {
        return;
    }

    try {
        const result = await apiRequest(`${API}/${id}`, {
            method: "DELETE"
        });

        showMessage(listMessage, result.message, "success");
        await loadStudents("active");

    } catch (error) {
        showMessage(listMessage, error.message);
    }
}

// RESTORE STUDENT

async function restoreStudent(id) {
    if (!confirm("Restore this student account?")) {
        return;
    }

    try {
        const result = await apiRequest(`${API}/${id}/restore`, {
            method: "POST"
        });

        showMessage(listMessage, result.message, "success");
        await loadStudents("inactive");

    } catch (error) {
        showMessage(listMessage, error.message);
    }
}

// ACTIVE AND INACTIVE FILTERS

document.getElementById("show-active").addEventListener("click", () => {
    document.getElementById("student-search").value = "";
    loadStudents("active");
});

document.getElementById("show-inactive").addEventListener("click", () => {
    document.getElementById("student-search").value = "";
    loadStudents("inactive");
});

// SEARCH AND FILTER STUDENTS

function applyStudentFilters() {
    const query = document.getElementById("student-search")
        .value.toLowerCase().trim();

    const departmentId = recordDepartmentFilter.value;
    const programmeId = recordProgrammeFilter.value;
    const levelId = recordLevelFilter.value;

    const filtered = currentStudents.filter(student => {
        const matchesSearch = [
            student.registration_number,
            student.full_name,
            student.email,
            student.phone,
            student.gender,
            student.nationality,
            student.state_of_origin,
            student.department_name,
            student.programme_name,
            student.level_name,
            student.course
        ].some(value =>
            String(value || "").toLowerCase().includes(query)
        );

        const matchesDepartment = !departmentId ||
            Number(student.department_id) === Number(departmentId);

        const matchesProgramme = !programmeId ||
            Number(student.programme_id) === Number(programmeId);

        const matchesLevel = !levelId ||
            Number(student.level_id) === Number(levelId);

        return matchesSearch &&
            matchesDepartment &&
            matchesProgramme &&
            matchesLevel;
    });

    displayStudents(filtered);

    showMessage(
        listMessage,
        `${filtered.length} of ${currentStudents.length} student record(s) shown.`,
        "success"
    );
}

document.getElementById("student-search").addEventListener(
    "input",
    applyStudentFilters
);

// INITIAL LOAD

async function initializeStudentManagement() {
    try {
        await loadDepartments();
        await loadRecordFilters();
        await loadStudents("active");
    } catch (error) {
        showMessage(formMessage, error.message);
    }
}

initializeStudentManagement();
