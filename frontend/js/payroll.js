"use strict";

// ==========================================
// AUMCHST PAYROLL MANAGEMENT
// ==========================================

const PAYROLL_API = "/payroll";
const STAFF_API = "/staff";
const LECTURER_API = "/lecturers";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

let payrollRecords = [];
let editingPayrollId = null;

const $ = id => document.getElementById(id);

function payrollRequest(url, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (ADMIN_TOKEN) {
        headers.Authorization = `Bearer ${ADMIN_TOKEN}`;
    }

    return fetch(url, { ...options, headers }).then(async response => {
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.detail || "Payroll request failed.");
        }

        return data;
    });
}

function showPayrollMessage(message, isError = false) {
    const box = $("payrollMessage");
    box.textContent = message;
    box.style.color = isError ? "#b42318" : "#087443";
}

function formatMoney(amount) {
    return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN"
    }).format(Number(amount || 0));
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

// ==========================================
// LOAD EMPLOYEES
// ==========================================

async function loadPayrollEmployees(selectedId = null) {
    const employeeType = $("employeeType").value;
    const select = $("employeeId");

    select.innerHTML = '<option value="">Loading employees...</option>';
    select.disabled = true;

    const endpoint = employeeType === "lecturer"
        ? `${LECTURER_API}/`
        : `${STAFF_API}/`;

    try {
        const employees = await payrollRequest(endpoint);

        select.innerHTML = '<option value="">Select Employee</option>';

        employees.forEach(person => {
            const isActive = employeeType === "lecturer"
                ? Boolean(person.is_active)
                : person.status === "active";

            if (!isActive) return;

            const publicId = employeeType === "lecturer"
                ? person.lecturer_id
                : person.employee_id;

            const option = document.createElement("option");
            option.value = person.id;
            option.textContent =
                `${publicId || person.id} - ${person.full_name}`;

            select.appendChild(option);
        });

        if (selectedId !== null) {
            select.value = String(selectedId);
        }

        if (select.options.length === 1) {
            showPayrollMessage(
                `No active ${employeeType} records were found.`,
                true
            );
        }
    } catch (error) {
        select.innerHTML = '<option value="">Unable to load employees</option>';
        showPayrollMessage(
            `Unable to load ${employeeType}: ${error.message}`,
            true
        );
    } finally {
        select.disabled = editingPayrollId !== null;
    }
}

$("employeeType").addEventListener("change", async () => {
    if (editingPayrollId !== null) return;
    await loadPayrollEmployees();
});

// ==========================================
// LOAD PAYROLL RECORDS
// ==========================================

async function loadPayrolls() {
    const month = $("filterMonth").value.trim();
    const status = $("filterStatus").value;

    const params = new URLSearchParams();

    if (month) params.set("payment_month", month);
    if (status) params.set("payment_status", status);

    try {
        const query = params.toString();
        const url = query
            ? `${PAYROLL_API}/?${query}`
            : `${PAYROLL_API}/`;

        payrollRecords = await payrollRequest(url);

        renderPayrolls();
        await loadPayrollSummary(month);
    } catch (error) {
        showPayrollMessage(error.message, true);
    }
}

function renderPayrolls() {
    const tbody = $("payrollTableBody");

    if (!payrollRecords.length) {
        tbody.innerHTML =
            '<tr><td colspan="9">No payroll records found.</td></tr>';
        return;
    }

    tbody.innerHTML = payrollRecords.map(record => {
        const employeeName =
            record.employee_name || record.staff_name || "Unknown";

        const employeeType =
            record.employee_type === "lecturer" ? "Lecturer" : "Staff";

        return `
            <tr>
                <td>${escapeHTML(record.payroll_reference)}</td>
                <td>${employeeType}</td>
                <td>
                    ${escapeHTML(employeeName)}
                    <br>
                    <small>${escapeHTML(record.employee_id || "")}</small>
                </td>
                <td>${escapeHTML(record.payment_month)}</td>
                <td>${formatMoney(record.gross_salary)}</td>
                <td>${formatMoney(record.deductions)}</td>
                <td>${formatMoney(record.net_salary)}</td>
                <td>${escapeHTML(record.payment_status)}</td>
                <td>
                    <button type="button"
                        onclick="editPayroll(${record.id})">Edit</button>
                    ${
                        record.payment_status === "pending"
                        ? `
                            <button type="button"
                                onclick="markPayrollPaid(${record.id})">
                                Mark Paid
                            </button>
                            <button type="button"
                                onclick="deletePayroll(${record.id})">
                                Delete
                            </button>
                        `
                        : ""
                    }
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// PAYROLL SUMMARY
// ==========================================

async function loadPayrollSummary(month = "") {
    try {
        const params = new URLSearchParams();
        if (month) params.set("payment_month", month);

        const query = params.toString();
        const url = query
            ? `${PAYROLL_API}/summary?${query}`
            : `${PAYROLL_API}/summary`;

        const summary = await payrollRequest(url);

        $("totalPayrolls").textContent =
            summary.total_payrolls || 0;

        $("paidPayrolls").textContent =
            summary.paid_payrolls || 0;

        $("pendingPayrolls").textContent =
            summary.pending_payrolls || 0;

        $("totalNetSalary").textContent =
            formatMoney(summary.total_net_salary);
    } catch (error) {
        showPayrollMessage(error.message, true);
    }
}

// ==========================================
// CREATE AND UPDATE PAYROLL
// ==========================================

$("payrollForm").addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        basic_salary: Number($("basicSalary").value),
        allowances: Number($("allowances").value || 0),
        bonuses: Number($("bonuses").value || 0),
        deductions: Number($("deductions").value || 0),
        payment_month: $("paymentMonth").value.trim()
    };

    if (editingPayrollId === null) {
        const employeeType = $("employeeType").value;
        const employeeId = Number($("employeeId").value);

        if (!employeeId) {
            showPayrollMessage("Please select an employee.", true);
            return;
        }

        payload.employee_type = employeeType;

        if (employeeType === "lecturer") {
            payload.lecturer_id = employeeId;
        } else {
            payload.staff_id = employeeId;
        }
    }

    try {
        if (editingPayrollId === null) {
            await payrollRequest(`${PAYROLL_API}/`, {
                method: "POST",
                body: JSON.stringify(payload)
            });

            showPayrollMessage("Payroll created successfully.");
        } else {
            await payrollRequest(
                `${PAYROLL_API}/${editingPayrollId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(payload)
                }
            );

            showPayrollMessage("Payroll updated successfully.");
        }

        resetPayrollForm();
        await loadPayrolls();
    } catch (error) {
        showPayrollMessage(error.message, true);
    }
});

// ==========================================
// EDIT PAYROLL
// ==========================================

window.editPayroll = async function (id) {
    const record = payrollRecords.find(item => item.id === id);

    if (!record) return;

    editingPayrollId = id;

    $("employeeType").value =
        record.employee_type || "staff";

    $("employeeType").disabled = true;

    await loadPayrollEmployees(
        record.employee_type === "lecturer"
            ? record.lecturer_id
            : record.staff_id
    );

    $("employeeId").disabled = true;

    $("paymentMonth").value = record.payment_month;
    $("basicSalary").value = record.basic_salary;
    $("allowances").value = record.allowances;
    $("bonuses").value = record.bonuses;
    $("deductions").value = record.deductions;

    $("payrollFormTitle").textContent = "Update Payroll";
    $("payrollSubmitButton").textContent = "Save Changes";
    $("cancelPayrollEdit").hidden = false;

    window.scrollTo({ top: 0, behavior: "smooth" });
};

function resetPayrollForm() {
    editingPayrollId = null;

    $("payrollForm").reset();
    $("employeeType").disabled = false;
    $("employeeId").disabled = false;

    $("allowances").value = 0;
    $("bonuses").value = 0;
    $("deductions").value = 0;

    $("payrollFormTitle").textContent = "Create Employee Payroll";
    $("payrollSubmitButton").textContent = "Create Payroll";
    $("cancelPayrollEdit").hidden = true;

    loadPayrollEmployees();
}

$("cancelPayrollEdit").addEventListener(
    "click",
    resetPayrollForm
);

// ==========================================
// MARK PAYROLL AS PAID
// ==========================================

window.markPayrollPaid = async function (id) {
    const paymentDate = prompt(
        "Enter payment date (YYYY-MM-DD):"
    );

    if (!paymentDate) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
        showPayrollMessage("Invalid date format.", true);
        return;
    }

    const paymentMethod = prompt(
        "Enter payment method (Bank Transfer, Cash, etc.):"
    );

    if (!paymentMethod) return;

    try {
        await payrollRequest(`${PAYROLL_API}/${id}`, {
            method: "PUT",
            body: JSON.stringify({
                payment_status: "paid",
                payment_date: paymentDate,
                payment_method: paymentMethod
            })
        });

        showPayrollMessage("Payroll marked as paid.");
        await loadPayrolls();
    } catch (error) {
        showPayrollMessage(error.message, true);
    }
};

// ==========================================
// DELETE PAYROLL
// ==========================================

window.deletePayroll = async function (id) {
    if (!confirm("Are you sure you want to delete this payroll?")) {
        return;
    }

    try {
        await payrollRequest(`${PAYROLL_API}/${id}`, {
            method: "DELETE"
        });

        showPayrollMessage("Payroll deleted successfully.");
        await loadPayrolls();
    } catch (error) {
        showPayrollMessage(error.message, true);
    }
};

// ==========================================
// FILTERS
// ==========================================

$("filterPayrolls").addEventListener("click", loadPayrolls);

$("resetPayrollFilter").addEventListener("click", () => {
    $("filterMonth").value = "";
    $("filterStatus").value = "";
    loadPayrolls();
});

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    if (!ADMIN_TOKEN) {
        showPayrollMessage(
            "Admin session not found. Please log in again.",
            true
        );
        return;
    }

    await loadPayrollEmployees();
    await loadPayrolls();
});
