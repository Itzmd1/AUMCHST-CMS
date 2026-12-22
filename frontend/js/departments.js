const API = "/departments";
let departments = [];
let editingId = null;

const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("department-form");
const table = document.getElementById("departments-table");
const message = document.getElementById("department-message");

const total = document.getElementById("total-departments");
const active = document.getElementById("active-departments");
const inactive = document.getElementById("inactive-departments");

const nameInput = document.getElementById("department-name");
const descriptionInput = document.getElementById("department-description");

const saveButton = document.getElementById("save-button");
const cancelButton = document.getElementById("cancel-edit");
const title = document.getElementById("form-title");

const searchInput = document.getElementById("department-search");
const refreshButton = document.getElementById("refresh-departments");

function showMessage(text, success = false) {
    if (!message) return;
    message.textContent = text;
    message.style.color = success ? "green" : "red";
}

function headers() {
    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}

async function loadDepartments() {
    if (!token) {
        showMessage("Ka sake shiga Admin Dashboard.");
        return;
    }

    try {
        const response = await fetch(`${API}/admin/all`, {
            headers: headers()
        });

        if (!response.ok) {
            throw new Error(await response.text());
        }

        const data = await response.json();
        departments = Array.isArray(data) ? data : [];
        renderDepartments();

        showMessage("An loda bayanan Departments.", true);
    } catch (error) {
        console.error(error);
        showMessage("Kuskure wajen loda Departments: " + error.message);
    }
}

function renderDepartments() {
    if (!table) return;

    const query = searchInput
        ? searchInput.value.toLowerCase().trim()
        : "";

    const filtered = departments.filter(dept =>
        (dept.name || "").toLowerCase().includes(query) ||
        (dept.department_code || "").toLowerCase().includes(query)
    );

    table.innerHTML = "";

    filtered.forEach(dept => {
        const isActive =
            Number(dept.is_active) === 1 || dept.is_active === true;

        const row = document.createElement("tr");

        const values = [
            dept.id,
            dept.department_code || "",
            dept.name || "",
            dept.description || "",
            isActive ? "Active" : "Inactive"
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        const actions = document.createElement("td");

        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.type = "button";
        edit.addEventListener("click", () => editDepartment(dept.id));

        const status = document.createElement("button");
        status.textContent = isActive ? "Deactivate" : "Activate";
        status.type = "button";
        status.addEventListener("click", () =>
            changeDepartmentStatus(dept.id, !isActive)
        );

        actions.append(edit, status);
        row.appendChild(actions);
        table.appendChild(row);
    });

    updateStatistics();
}

function updateStatistics() {
    const activeCount = departments.filter(dept =>
        Number(dept.is_active) === 1 || dept.is_active === true
    ).length;

    if (total) total.textContent = departments.length;
    if (active) active.textContent = activeCount;
    if (inactive) inactive.textContent = departments.length - activeCount;
}

if (form) {
    form.addEventListener("submit", async event => {
        event.preventDefault();

        const payload = {
            name: nameInput.value.trim(),
            description: descriptionInput.value.trim()
        };

        if (!payload.name) {
            showMessage("Shigar da sunan Department.");
            return;
        }

        const url = editingId
            ? `${API}/${editingId}`
            : `${API}/register`;

        try {
            saveButton.disabled = true;

            const response = await fetch(url, {
                method: editingId ? "PUT" : "POST",
                headers: headers(),
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.detail || "An samu kuskure.");
            }

            showMessage("An ajiye Department cikin nasara.", true);
            resetForm();
            await loadDepartments();

        } catch (error) {
            showMessage(error.message);
        } finally {
            saveButton.disabled = false;
        }
    });
}

function editDepartment(id) {
    const dept = departments.find(item => item.id === id);
    if (!dept) return;

    editingId = id;
    nameInput.value = dept.name || "";
    descriptionInput.value = dept.description || "";

    if (title) title.textContent = "Edit Department";
    if (saveButton) saveButton.textContent = "Update Department";
    if (cancelButton) cancelButton.style.display = "inline-block";
}

async function changeDepartmentStatus(id, status) {
    if (!confirm("Kana son canza matsayin Department?")) return;

    try {
        const response = await fetch(
            `${API}/${id}/status?is_active=${status}`,
            {
                method: "PATCH",
                headers: headers()
            }
        );

        if (!response.ok) {
            throw new Error(await response.text());
        }

        showMessage("An canza matsayin Department.", true);
        await loadDepartments();
    } catch (error) {
        showMessage(error.message);
    }
}

function resetForm() {
    if (form) form.reset();

    editingId = null;

    if (title) title.textContent = "Register Department";
    if (saveButton) saveButton.textContent = "Save Department";
    if (cancelButton) cancelButton.style.display = "none";
}

if (cancelButton) {
    cancelButton.addEventListener("click", resetForm);
}

if (searchInput) {
    searchInput.addEventListener("input", renderDepartments);
}

if (refreshButton) {
    refreshButton.addEventListener("click", loadDepartments);
}

loadDepartments();
















