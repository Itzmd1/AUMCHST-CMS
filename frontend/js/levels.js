
const API = "/levels";

let levels = [];
let departments = [];
let programmes = [];
let editingId = null;

const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("level-form");
const table = document.getElementById("levels-table");
const message = document.getElementById("level-message");

const departmentSelect = document.getElementById("department-id");
const programmeSelect = document.getElementById("programme-id");
const programmeFilter = document.getElementById("programme-filter");

const codeInput = document.getElementById("level-code");
const nameInput = document.getElementById("level-name");
const orderInput = document.getElementById("display-order");

const saveButton = document.getElementById("save-button");
const cancelButton = document.getElementById("cancel-edit");
const formTitle = document.getElementById("form-title");
const searchInput = document.getElementById("level-search");

function headers() {
    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "green" : "red";
}

async function fetchJSON(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...headers(),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.detail || "Request failed. Please try again."
        );
    }

    return data;
}

async function loadDepartments() {
    const data = await fetchJSON("/departments/");
    departments = Array.isArray(data) ? data : [];

    departmentSelect.innerHTML =
        '<option value="">Select Department</option>';

    departments.forEach(department => {
        const option = document.createElement("option");
        option.value = department.id;
        option.textContent = department.name;
        departmentSelect.appendChild(option);
    });
}

async function loadProgrammes(departmentId = "") {
    const data = await fetchJSON("/programmes/");
    const allProgrammes = Array.isArray(data) ? data : [];

    programmes = departmentId
        ? allProgrammes.filter(
            item => Number(item.department_id) === Number(departmentId)
        )
        : allProgrammes;

    programmeSelect.innerHTML =
        '<option value="">Select Programme</option>';

    programmes.forEach(programme => {
        const option = document.createElement("option");
        option.value = programme.id;
        option.textContent = programme.programme_name;
        programmeSelect.appendChild(option);
    });

    programmeSelect.disabled = programmes.length === 0;
}

function loadProgrammeFilter() {
    programmeFilter.innerHTML =
        '<option value="">All Programmes</option>';

    programmes.forEach(programme => {
        const option = document.createElement("option");
        option.value = programme.id;
        option.textContent = programme.programme_name;
        programmeFilter.appendChild(option);
    });
}

async function loadLevels() {
    try {
        levels = await fetchJSON(`${API}/admin/all`);

        if (!Array.isArray(levels)) {
            levels = [];
        }

        renderLevels();
    } catch (error) {
        showMessage("Could not load levels: " + error.message);
    }
}

function getDepartmentName(programmeId) {
    const programme = programmes.find(
        item => Number(item.id) === Number(programmeId)
    );

    if (!programme) return "Unknown";

    const department = departments.find(
        item => Number(item.id) === Number(programme.department_id)
    );

    return department ? department.name : "Unknown";
}

function renderLevels() {
    const query = searchInput.value.toLowerCase().trim();
    const selectedProgramme = programmeFilter.value;

    const filtered = levels.filter(level => {
        const departmentName =
            getDepartmentName(level.programme_id);

        const matchesSearch = [
            level.level_code,
            level.level_name,
            level.programme_name,
            departmentName
        ].some(value =>
            String(value || "").toLowerCase().includes(query)
        );

        const matchesProgramme =
            !selectedProgramme ||
            Number(level.programme_id) === Number(selectedProgramme);

        return matchesSearch && matchesProgramme;
    });

    table.innerHTML = "";

    if (filtered.length === 0) {
        table.innerHTML =
            '<tr><td colspan="8">No academic levels found.</td></tr>';
        return;
    }

    filtered.forEach(level => {
        const isActive =
            level.is_active === true ||
            Number(level.is_active) === 1;

        const row = document.createElement("tr");

        const values = [
            level.id,
            getDepartmentName(level.programme_id),
            level.programme_name || "",
            level.level_code || "",
            level.level_name || "",
            level.display_order,
            isActive ? "Active" : "Inactive"
        ];

        values.forEach((value, index) => {
            const cell = document.createElement("td");
            cell.textContent = value;

            if (index === 6) {
                cell.style.color = isActive ? "green" : "red";
            }

            row.appendChild(cell);
        });

        const actions = document.createElement("td");

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => {
            editLevel(level.id);
        });

        const statusButton = document.createElement("button");
        statusButton.type = "button";
        statusButton.textContent =
            isActive ? "Deactivate" : "Activate";

        statusButton.addEventListener("click", () => {
            changeLevelStatus(level.id, !isActive);
        });

        actions.append(editButton, statusButton);
        row.appendChild(actions);
        table.appendChild(row);
    });
}

async function editLevel(id) {
    const level = levels.find(
        item => Number(item.id) === Number(id)
    );

    if (!level) return;

    const programme = programmes.find(
        item => Number(item.id) === Number(level.programme_id)
    );

    if (!programme) {
        showMessage("The programme linked to this level is unavailable.");
        return;
    }

    editingId = id;

    departmentSelect.value = programme.department_id;

    await loadProgrammes(programme.department_id);
    programmeSelect.value = level.programme_id;

    codeInput.value = level.level_code || "";
    nameInput.value = level.level_name || "";
    orderInput.value = level.display_order || 1;

    formTitle.textContent = "Edit Academic Level";
    saveButton.textContent = "Update Level";
    cancelButton.style.display = "inline-block";

    form.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

async function changeLevelStatus(id, status) {
    const action = status ? "activate" : "deactivate";

    if (!confirm(`Are you sure you want to ${action} this level?`)) {
        return;
    }

    try {
        await fetchJSON(
            `${API}/${id}/status?is_active=${status}`,
            { method: "PATCH" }
        );

        showMessage("Level status updated successfully.", true);
        await loadLevels();

    } catch (error) {
        showMessage(error.message);
    }
}

function resetForm() {
    form.reset();
    editingId = null;

    departmentSelect.value = "";

    programmeSelect.innerHTML =
        '<option value="">Select Programme</option>';

    programmeSelect.disabled = true;
    orderInput.value = 1;

    formTitle.textContent = "Register Academic Level";
    saveButton.textContent = "Save Level";
    cancelButton.style.display = "none";
}

departmentSelect.addEventListener("change", async () => {
    try {
        await loadProgrammes(departmentSelect.value);
    } catch (error) {
        showMessage(error.message);
    }
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        level_code: codeInput.value.trim().toUpperCase(),
        level_name: nameInput.value.trim(),
        programme_id: Number(programmeSelect.value),
        display_order: Number(orderInput.value)
    };

    if (!payload.programme_id) {
        showMessage("Please select a programme.");
        return;
    }

    if (!payload.level_code || !payload.level_name) {
        showMessage("Level code and level name are required.");
        return;
    }

    try {
        saveButton.disabled = true;

        const url = editingId
            ? `${API}/${editingId}`
            : `${API}/register`;

        await fetchJSON(url, {
            method: editingId ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });

        showMessage(
            editingId
                ? "Level updated successfully."
                : "Level registered successfully.",
            true
        );

        resetForm();
        await loadLevels();

    } catch (error) {
        showMessage(error.message);
    } finally {
        saveButton.disabled = false;
    }
});

cancelButton.addEventListener("click", resetForm);

searchInput.addEventListener("input", renderLevels);

programmeFilter.addEventListener("change", renderLevels);

document.getElementById("refresh-levels")
    .addEventListener("click", loadLevels);

async function initializePage() {
    if (!token) {
        showMessage("Please log in through the Admin Dashboard.");
        return;
    }

    try {
        await loadDepartments();
        await loadProgrammes();
        loadProgrammeFilter();
        await loadLevels();

    } catch (error) {
        showMessage(
            "Page initialization failed: " + error.message
        );
    }
}

initializePage();
