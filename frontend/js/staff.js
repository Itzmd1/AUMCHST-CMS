"use strict";

const STAFF_API = "/staff/";
const STAFF_TOKEN = sessionStorage.getItem("aum_admin_token");

let editingStaffId = null;
let staffRecords = [];

const staffForm = document.getElementById("staff-form");
const staffMessage = document.getElementById("staff-message");
const staffTable = document.getElementById("staff-table");

function staffHeaders(json = true) {
    const headers = {};

    if (json) {
        headers["Content-Type"] = "application/json";
    }

    if (STAFF_TOKEN) {
        headers["Authorization"] = `Bearer ${STAFF_TOKEN}`;
    }

    return headers;
}

function showStaffMessage(message, type = "success") {
    staffMessage.textContent = message;
    staffMessage.style.color =
        type === "error" ? "#b00020" : "#087443";

    staffMessage.style.background =
        type === "error" ? "#ffe8e8" : "#e7f6ed";
}

async function staffRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...staffHeaders(options.body !== undefined),
            ...(options.headers || {})
        }
    });

    const responseText = await response.text();
    let result = {};

    try {
        result = responseText ? JSON.parse(responseText) : {};
    } catch {
        result = { detail: responseText || "Empty server response" };
    }

    if (!response.ok) {
        const detail = result.detail || result.message || response.statusText;
        throw new Error(`HTTP ${response.status}: ${detail}`);
    }

    return result;
}

function getStaffFormData() {
    return {
        employee_id: document.getElementById("employee_id").value.trim(),
        full_name: document.getElementById("full_name").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: document.getElementById("phone").value.trim(),
        gender: document.getElementById("gender").value || null,
        department: document.getElementById("department").value.trim(),
        designation: document.getElementById("designation").value.trim(),
        staff_category: document.getElementById("staff_category").value,
        employment_type: document.getElementById("employment_type").value,
        employment_date: document.getElementById("employment_date").value,
        qualification:
            document.getElementById("qualification").value.trim() || null,
        address:
            document.getElementById("address").value.trim() || null
    };
}

function resetStaffForm() {
    staffForm.reset();
    editingStaffId = null;

    document.getElementById("employee_id").disabled = false;
    document.getElementById("staff-form-title").textContent =
        "Register New Staff";

    document.getElementById("staff-save-button").textContent =
        "Register Staff";

    document.getElementById("staff-cancel-edit").style.display =
        "none";
}

staffForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const button = document.getElementById("staff-save-button");
    button.disabled = true;

    try {
        const data = getStaffFormData();

        let result;

        if (editingStaffId) {
            delete data.employee_id;

            result = await staffRequest(
                `${STAFF_API}${editingStaffId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(data)
                }
            );
        } else {
            result = await staffRequest(STAFF_API, {
                method: "POST",
                body: JSON.stringify(data)
            });
        }

        showStaffMessage(result.message || "Staff record saved.");
        resetStaffForm();
        await loadStaff();
        await loadStaffSummary();

    } catch (error) {
        showStaffMessage(error.message, "error");
    } finally {
        button.disabled = false;
    }
});

async function loadStaff() {
    staffTable.innerHTML =
        '<tr><td colspan="10">Loading staff records...</td></tr>';

    try {
        const search = document.getElementById("staff-search").value.trim();
        const status = document.getElementById("staff-status-filter").value;

        const params = new URLSearchParams();

        if (search) params.set("search", search);
        if (status) params.set("status", status);

        const url = `${STAFF_API}?${params.toString()}`;

        staffRecords = await staffRequest(url);

        displayStaff(staffRecords);

    } catch (error) {
        staffTable.innerHTML =
            `<tr><td colspan="10">${escapeStaffText(error.message)}</td></tr>`;

        showStaffMessage(error.message, "error");
    }
}

function escapeStaffText(value) {
    const element = document.createElement("span");
    element.textContent = value ?? "";
    return element.innerHTML;
}

function displayStaff(records) {
    staffTable.innerHTML = "";

    if (!records.length) {
        staffTable.innerHTML =
            '<tr><td colspan="10">No staff records found.</td></tr>';
        return;
    }

    records.forEach(staff => {
        const row = document.createElement("tr");

        const values = [
            staff.employee_id,
            staff.full_name,
            staff.email,
            staff.phone,
            staff.department,
            staff.designation,
            staff.staff_category,
            staff.employment_type,
            staff.status
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value ?? "---";
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.className = "staff-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => editStaff(staff.id));

        const statusButton = document.createElement("button");
        statusButton.type = "button";

        statusButton.textContent =
            staff.status === "active" ? "Deactivate" : "Activate";

        statusButton.addEventListener(
            "click",
            () => toggleStaffStatus(staff)
        );

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";
        deleteButton.addEventListener(
            "click",
            () => deleteStaff(staff.id)
        );

        actions.append(editButton, statusButton, deleteButton);
        row.appendChild(actions);

        staffTable.appendChild(row);
    });
}

async function loadStaffSummary() {
    try {
        const summary = await staffRequest("/staff/summary");

        document.getElementById("total-staff").textContent =
            summary.total_staff ?? 0;

        document.getElementById("active-staff").textContent =
            summary.active_staff ?? 0;

        document.getElementById("inactive-staff").textContent =
            summary.inactive_staff ?? 0;

    } catch (error) {
        console.error("Staff summary:", error);
    }
}

function editStaff(staffId) {
    const staff = staffRecords.find(
        item => item.id === staffId
    );

    if (!staff) {
        showStaffMessage("Staff record not found.", "error");
        return;
    }

    editingStaffId = staff.id;

    const fields = [
        "employee_id",
        "full_name",
        "email",
        "phone",
        "gender",
        "department",
        "designation",
        "staff_category",
        "employment_type",
        "employment_date",
        "qualification",
        "address"
    ];

    fields.forEach(field => {
        const input = document.getElementById(field);

        if (input) {
            input.value = staff[field] ?? "";
        }
    });

    document.getElementById("employee_id").disabled = true;

    document.getElementById("staff-form-title").textContent =
        "Update Staff Information";

    document.getElementById("staff-save-button").textContent =
        "Update Staff";

    document.getElementById("staff-cancel-edit").style.display =
        "inline-block";

    document.getElementById("staff-form-title").scrollIntoView({
        behavior: "smooth"
    });
}

async function toggleStaffStatus(staff) {
    const newStatus =
        staff.status === "active" ? "inactive" : "active";

    if (!confirm(
        `Change ${staff.full_name}'s status to ${newStatus}?`
    )) {
        return;
    }

    try {
        const result = await staffRequest(
            `${STAFF_API}${staff.id}`,
            {
                method: "PUT",
                body: JSON.stringify({ status: newStatus })
            }
        );

        showStaffMessage(result.message);
        await loadStaff();
        await loadStaffSummary();

    } catch (error) {
        showStaffMessage(error.message, "error");
    }
}

async function deleteStaff(staffId) {
    const staff = staffRecords.find(
        item => item.id === staffId
    );

    if (!staff) return;

    if (!confirm(
        `Are you sure you want to delete ${staff.full_name}'s record?`
    )) {
        return;
    }

    try {
        const result = await staffRequest(
            `${STAFF_API}${staffId}`,
            { method: "DELETE" }
        );

        showStaffMessage(result.message);
        await loadStaff();
        await loadStaffSummary();

    } catch (error) {
        showStaffMessage(error.message, "error");
    }
}

document.getElementById("staff-cancel-edit")
    .addEventListener("click", resetStaffForm);

document.getElementById("staff-refresh")
    .addEventListener("click", async () => {
        await loadStaff();
        await loadStaffSummary();
    });

document.getElementById("staff-status-filter")
    .addEventListener("change", loadStaff);

let staffSearchTimer;

document.getElementById("staff-search")
    .addEventListener("input", () => {
        clearTimeout(staffSearchTimer);

        staffSearchTimer = setTimeout(loadStaff, 350);
    });

document.addEventListener("DOMContentLoaded", async () => {
    if (!STAFF_TOKEN) {
        showStaffMessage(
            "Admin session not found. Please log in again.",
            "error"
        );
        return;
    }

    await loadStaff();
    await loadStaffSummary();
});
