"use strict";

// ==========================================
// AUMCHST COMPLAINT MANAGEMENT
// ==========================================

const COMPLAINT_API = "/complaints";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

const $ = id => document.getElementById(id);

let complaints = [];

// ==========================================
// API REQUEST
// ==========================================

async function complaintRequest(url, options = {}) {
    if (!ADMIN_TOKEN) {
        throw new Error("Admin login required. Please log in again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${ADMIN_TOKEN}`,
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Request failed.");
    }

    return data;
}

// ==========================================
// MESSAGE
// ==========================================

function showComplaintMessage(message, type = "success") {
    const box = $("complaintMessage");
    if (!box) return;

    box.textContent = message;
    box.className = `message ${type}`;

    setTimeout(() => {
        box.textContent = "";
    }, 5000);
}

// ==========================================
// SAFE HTML
// ==========================================

function escapeComplaintHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// ==========================================
// SUMMARY
// ==========================================

async function loadComplaintSummary() {
    const data = await complaintRequest(`${COMPLAINT_API}/summary`);

    $("totalComplaints").textContent = data.total_complaints ?? 0;
    $("openComplaints").textContent = data.open_complaints ?? 0;
    $("progressComplaints").textContent = data.in_progress_complaints ?? 0;
    $("resolvedComplaints").textContent = data.resolved_complaints ?? 0;
    $("closedComplaints").textContent = data.closed_complaints ?? 0;
    $("urgentComplaints").textContent = data.urgent_complaints ?? 0;
}

// ==========================================
// LOAD COMPLAINTS
// ==========================================

async function loadComplaints() {
    const params = new URLSearchParams();

    const status = $("filterStatus").value;
    const priority = $("filterPriority").value;
    const search = $("searchComplaint").value.trim();

    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (search) params.set("search", search);

    const tbody = $("complaintsTable");
    tbody.innerHTML = '<tr><td colspan="8">Loading...</td></tr>';

    try {
        complaints = await complaintRequest(
            `${COMPLAINT_API}/?${params.toString()}`
        );

        renderComplaints();
    } catch (error) {
        tbody.innerHTML =
            '<tr><td colspan="8">Unable to load complaints.</td></tr>';
        showComplaintMessage(error.message, "error");
    }
}

// ==========================================
// RENDER TABLE
// ==========================================

function renderComplaints() {
    const tbody = $("complaintsTable");

    if (!complaints.length) {
        tbody.innerHTML =
            '<tr><td colspan="8">No complaints found.</td></tr>';
        return;
    }

    tbody.innerHTML = complaints.map(item => {
        const date = item.created_at
            ? new Date(item.created_at).toLocaleDateString()
            : "-";

        return `
            <tr>
                <td>${escapeComplaintHTML(item.ticket_number)}</td>
                <td>${escapeComplaintHTML(item.submitted_by)}</td>
                <td>${escapeComplaintHTML(item.subject)}</td>
                <td>${escapeComplaintHTML(item.category)}</td>
                <td>${escapeComplaintHTML(item.priority)}</td>
                <td>
                    <span class="status ${escapeComplaintHTML(item.status)}">
                        ${escapeComplaintHTML(item.status.replace("_", " "))}
                    </span>
                </td>
                <td>${escapeComplaintHTML(date)}</td>
                <td>
                    <div class="actions">
                        <button class="btn btn-secondary"
                            onclick="viewComplaint(${Number(item.id)})">
                            View / Edit
                        </button>
                        <button class="btn btn-danger"
                            onclick="deleteComplaint(${Number(item.id)})">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// VIEW COMPLAINT
// ==========================================

async function viewComplaint(id) {
    try {
        const item = await complaintRequest(`${COMPLAINT_API}/${id}`);

        $("complaintDetailsPanel").hidden = false;
        $("editComplaintId").value = item.id;

        $("complaintDetails").innerHTML = `
            <p><strong>Ticket:</strong>
                ${escapeComplaintHTML(item.ticket_number)}</p>
            <p><strong>Submitted By:</strong>
                ${escapeComplaintHTML(item.submitted_by)}</p>
            <p><strong>User Type:</strong>
                ${escapeComplaintHTML(item.user_type)}</p>
            <p><strong>Subject:</strong>
                ${escapeComplaintHTML(item.subject)}</p>
            <p><strong>Category:</strong>
                ${escapeComplaintHTML(item.category)}</p>
            <p><strong>Description:</strong><br>
                ${escapeComplaintHTML(item.description)}</p>
        `;

        $("editStatus").value = item.status;
        $("editPriority").value = item.priority;
        $("editAssignedTo").value = item.assigned_to || "";
        $("editResponse").value = item.admin_response || "";

        $("complaintDetailsPanel").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {
        showComplaintMessage(error.message, "error");
    }
}

// ==========================================
// UPDATE COMPLAINT
// ==========================================

$("updateComplaintForm").addEventListener("submit", async event => {
    event.preventDefault();

    const id = $("editComplaintId").value;
    if (!id) return;

    const payload = {
        status: $("editStatus").value,
        priority: $("editPriority").value,
        assigned_to: $("editAssignedTo").value.trim() || null,
        admin_response: $("editResponse").value.trim() || null
    };

    try {
        await complaintRequest(`${COMPLAINT_API}/${id}`, {
            method: "PUT",
            body: JSON.stringify(payload)
        });

        showComplaintMessage("Complaint updated successfully.");
        $("complaintDetailsPanel").hidden = true;

        await refreshComplaintPage();

    } catch (error) {
        showComplaintMessage(error.message, "error");
    }
});

// ==========================================
// DELETE COMPLAINT
// ==========================================

async function deleteComplaint(id) {
    if (!confirm("Are you sure you want to delete this complaint?")) {
        return;
    }

    try {
        await complaintRequest(`${COMPLAINT_API}/${id}`, {
            method: "DELETE"
        });

        showComplaintMessage("Complaint deleted successfully.");
        $("complaintDetailsPanel").hidden = true;

        await refreshComplaintPage();

    } catch (error) {
        showComplaintMessage(error.message, "error");
    }
}

// ==========================================
// REFRESH
// ==========================================

async function refreshComplaintPage() {
    try {
        await Promise.all([
            loadComplaintSummary(),
            loadComplaints()
        ]);
    } catch (error) {
        showComplaintMessage(error.message, "error");
    }
}

// ==========================================
// EVENTS
// ==========================================

$("refreshComplaints").addEventListener(
    "click",
    refreshComplaintPage
);

$("filterStatus").addEventListener(
    "change",
    loadComplaints
);

$("filterPriority").addEventListener(
    "change",
    loadComplaints
);

let complaintSearchTimer;

$("searchComplaint").addEventListener("input", () => {
    clearTimeout(complaintSearchTimer);

    complaintSearchTimer = setTimeout(
        loadComplaints,
        400
    );
});

$("cancelEdit").addEventListener("click", () => {
    $("complaintDetailsPanel").hidden = true;
});

// ==========================================
// START
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    refreshComplaintPage();
});
