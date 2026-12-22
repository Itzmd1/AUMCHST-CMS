"use strict";

// ============================================
// AUM COLLEGE OF HEALTH SCIENCE AND TECHNOLOGY
// PROGRAMME MANAGEMENT
// ============================================

const API = "/programmes";
const DEPARTMENT_API = "/departments";

const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("programme-form");
const programmeId = document.getElementById("programme-id");
const programmeName = document.getElementById("programme-name");
const departmentSelect = document.getElementById("department-id");
const durationInput = document.getElementById("programme-duration");
const descriptionInput = document.getElementById("programme-description");

const saveButton = document.getElementById("save-button");
const cancelButton = document.getElementById("cancel-edit");
const formTitle = document.getElementById("form-title");

const formMessage = document.getElementById("form-message");
const listMessage = document.getElementById("list-message");

const tableBody = document.getElementById("programmes-table");
const searchInput = document.getElementById("programme-search");
const refreshButton = document.getElementById("refresh-programmes");

const totalElement = document.getElementById("total-programmes");
const activeElement = document.getElementById("active-programmes");
const inactiveElement = document.getElementById("inactive-programmes");

let programmes = [];
let departments = [];

// ============================================
// AUTHORIZATION
// ============================================

function getHeaders(json = false) {
    const headers = {};

    if (json) {
        headers["Content-Type"] = "application/json";
    }

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
}

// ============================================
// MESSAGE DISPLAY
// ============================================

function showFormMessage(message, type = "success") {
    if (!formMessage) return;

    formMessage.textContent = message;
    formMessage.className = `message ${type}`;
}

function showListMessage(message, type = "error") {
    if (!listMessage) return;

    listMessage.textContent = message;
    listMessage.className = `message ${type}`;
}

// ============================================
// SAFE HTML
// ============================================

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

// ============================================
// LOAD DEPARTMENTS
// ============================================

async function loadDepartments() {
    if (!departmentSelect) return;

    departmentSelect.innerHTML =
        '<option value="">Loading departments...</option>';

    try {
        const response = await fetch(`${DEPARTMENT_API}/`, {
            method: "GET",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Unable to load departments.");
        }

        departments = await response.json();

        departmentSelect.innerHTML =
            '<option value="">Select Department</option>';

        departments.forEach(department => {
            const option = document.createElement("option");

            option.value = department.id;
            option.textContent = department.name;

            departmentSelect.appendChild(option);
        });

        if (departments.length === 0) {
            departmentSelect.innerHTML =
                '<option value="">No departments available</option>';
        }

    } catch (error) {
        console.error("Department loading error:", error);

        departmentSelect.innerHTML =
            '<option value="">Failed to load departments</option>';

        showFormMessage(error.message, "error");
    }
}

// ============================================
// LOAD PROGRAMMES
// ============================================

async function loadProgrammes() {
    if (!tableBody) return;

    tableBody.innerHTML = `
        <tr>
            <td colspan="7">Loading programmes...</td>
        </tr>
    `;

    try {
        const response = await fetch(`${API}/admin/all`, {
            method: "GET",
            headers: getHeaders(),
            cache: "no-store"
        });

        if (response.status === 401 || response.status === 403) {
            throw new Error("Admin login is required. Please login again.");
        }

        if (!response.ok) {
            throw new Error("Unable to load programmes.");
        }

        programmes = await response.json();

        renderProgrammes(programmes);
        updateStatistics();

        showListMessage("");

    } catch (error) {
        console.error("Programme loading error:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="7">Unable to load programmes.</td>
            </tr>
        `;

        showListMessage(error.message, "error");
    }
}

// ============================================
// DISPLAY PROGRAMMES
// ============================================

function renderProgrammes(data) {
    if (!tableBody) return;

    tableBody.innerHTML = "";

    if (!data || data.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="7">No programmes found.</td>
            </tr>
        `;
        return;
    }

    data.forEach(programme => {
        const row = document.createElement("tr");

        const isActive =
            programme.is_active === true ||
            programme.is_active === 1;

        const status = isActive ? "Active" : "Inactive";
        const statusClass = isActive ? "active" : "inactive";

        const departmentName =
            programme.department_name ||
            programme.department?.name ||
            "";

        row.innerHTML = `
            <td>${escapeHTML(programme.programme_code)}</td>
            <td>${escapeHTML(programme.programme_name)}</td>
            <td>${escapeHTML(departmentName)}</td>
            <td>${escapeHTML(programme.duration)}</td>
            <td>
                <span class="status ${statusClass}">
                    ${status}
                </span>
            </td>
            <td>
                <button
                    type="button"
                    class="btn-edit"
                    data-action="edit"
                    data-id="${programme.id}">
                    Edit
                </button>

                <button
                    type="button"
                    class="btn-status"
                    data-action="status"
                    data-id="${programme.id}"
                    data-active="${isActive}">
                    ${isActive ? "Deactivate" : "Activate"}
                </button>
            </td>
        `;

        tableBody.appendChild(row);
    });
}

// ============================================
// STATISTICS
// ============================================

function updateStatistics() {
    const total = programmes.length;

    const active = programmes.filter(programme =>
        programme.is_active === true ||
        programme.is_active === 1
    ).length;

    const inactive = total - active;

    if (totalElement) {
        totalElement.textContent = total;
    }

    if (activeElement) {
        activeElement.textContent = active;
    }

    if (inactiveElement) {
        inactiveElement.textContent = inactive;
    }
}

// ============================================
// RESET FORM
// ============================================

function resetForm() {
    if (form) {
        form.reset();
    }

    if (programmeId) {
        programmeId.value = "";
    }

    if (formTitle) {
        formTitle.textContent = "Register New Programme";
    }

    if (saveButton) {
        saveButton.textContent = "Save Programme";
        saveButton.disabled = false;
    }

    if (cancelButton) {
        cancelButton.style.display = "none";
    }

    showFormMessage("");
}

// ============================================
// REGISTER AND UPDATE PROGRAMME
// ============================================

if (form) {
    form.addEventListener("submit", async function(event) {
        event.preventDefault();

        const name = programmeName.value.trim();
        const department = departmentSelect.value;
        const duration = durationInput.value.trim();
        const description = descriptionInput.value.trim();

        if (!name || !department || !duration) {
            showFormMessage(
                "Please fill all required fields.",
                "error"
            );
            return;
        }

        const payload = {
            programme_name: name,
            department_id: Number(department),
            duration: duration,
            description: description
        };

        const editingId = programmeId.value;

        const url = editingId
            ? `${API}/${editingId}`
            : `${API}/register`;

        const method = editingId ? "PUT" : "POST";

        if (saveButton) {
            saveButton.disabled = true;
            saveButton.textContent = "Saving...";
        }

        try {
            const response = await fetch(url, {
                method: method,
                headers: getHeaders(true),
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.detail || "Unable to save programme."
                );
            }

            showFormMessage(
                editingId
                    ? "Programme updated successfully."
                    : "Programme registered successfully.",
                "success"
            );

            resetForm();
            await loadProgrammes();

        } catch (error) {
            console.error("Save error:", error);
            showFormMessage(error.message, "error");

        } finally {
            if (saveButton) {
                saveButton.disabled = false;
                saveButton.textContent = programmeId.value
                    ? "Update Programme"
                    : "Save Programme";
            }
        }
    });
}

// ============================================
// EDIT PROGRAMME
// ============================================

function editProgramme(id) {
    const programme = programmes.find(
        item => String(item.id) === String(id)
    );

    if (!programme) {
        showListMessage("Programme not found.", "error");
        return;
    }

    programmeId.value = programme.id;
    programmeName.value = programme.programme_name || "";
    departmentSelect.value = programme.department_id || "";
    durationInput.value = programme.duration || "";
    descriptionInput.value = programme.description || "";

    if (formTitle) {
        formTitle.textContent = "Update Programme";
    }

    if (saveButton) {
        saveButton.textContent = "Update Programme";
    }

    if (cancelButton) {
        cancelButton.style.display = "inline-block";
    }

    showFormMessage("Editing programme.", "success");

    form.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

// ============================================
// ACTIVATE AND DEACTIVATE PROGRAMME
// ============================================

async function changeProgrammeStatus(id, currentStatus) {
    const newStatus = !currentStatus;
    const action = newStatus ? "activate" : "deactivate";

    if (!confirm(`Are you sure you want to ${action} this programme?`)) {
        return;
    }

    try {
        const response = await fetch(
            `${API}/${id}/status?is_active=${newStatus}`,
            {
                method: "PATCH",
                headers: getHeaders()
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.detail || "Unable to change programme status."
            );
        }

        showListMessage(
            `Programme ${action}d successfully.`,
            "success"
        );

        await loadProgrammes();

    } catch (error) {
        console.error("Status update error:", error);
        showListMessage(error.message, "error");
    }
}

// ============================================
// TABLE BUTTON EVENTS
// ============================================

if (tableBody) {
    tableBody.addEventListener("click", function(event) {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action === "edit") {
            editProgramme(id);
        }

        if (action === "status") {
            const currentStatus =
                button.dataset.active === "true";

            changeProgrammeStatus(id, currentStatus);
        }
    });
}

// ============================================
// CANCEL EDITING
// ============================================

if (cancelButton) {
    cancelButton.addEventListener("click", function() {
        resetForm();
    });
}

// ============================================
// SEARCH PROGRAMMES
// ============================================

if (searchInput) {
    searchInput.addEventListener("input", function() {
        const query = searchInput.value.toLowerCase().trim();

        const filtered = programmes.filter(programme => {
            const name = (
                programme.programme_name || ""
            ).toLowerCase();

            const code = (
                programme.programme_code || ""
            ).toLowerCase();

            const department = (
                programme.department_name ||
                programme.department?.name ||
                ""
            ).toLowerCase();

            return (
                name.includes(query) ||
                code.includes(query) ||
                department.includes(query)
            );
        });

        renderProgrammes(filtered);
    });
}

// ============================================
// REFRESH PROGRAMMES
// ============================================

if (refreshButton) {
    refreshButton.addEventListener("click", async function() {
        await loadDepartments();
        await loadProgrammes();
    });
}

// ============================================
// INITIALIZE PAGE
// ============================================

async function initializePage() {
    await loadDepartments();
    await loadProgrammes();
}

document.addEventListener("DOMContentLoaded", initializePage);
