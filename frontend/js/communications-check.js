
"use strict";

const API_BASE = "/communications";
const TOKEN_KEY = "aum_admin_token";

const adminToken = sessionStorage.getItem(TOKEN_KEY);

if (!adminToken) {
    window.location.replace("/admin-panel");
}

const communicationForm = document.getElementById("communication-form");
const recipientType = document.getElementById("recipient-type");
const studentField = document.getElementById("student-field");
const applicantField = document.getElementById("applicant-field");
const registrationInput = document.getElementById("registration-number");
const applicationInput = document.getElementById("application-number");
const sendButton = document.getElementById("send-button");
const sendMessage = document.getElementById("send-message");

const historyBody = document.getElementById("history-table-body");
const historyMessage = document.getElementById("history-message");

let currentOffset = 0;
const pageLimit = 50;
let currentTotal = 0;


function getHeaders() {
    return {
        "Authorization": `Bearer ${adminToken}`,
        "Content-Type": "application/json"
    };
}


async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...getHeaders(),
            ...(options.headers || {})
        }
    });

    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_KEY);
        window.location.replace("/admin-panel");
        throw new Error("Your administrator session has expired.");
    }

    let data = {};

    try {
        data = await response.json();
    } catch (error) {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || "The request could not be completed."
        );
    }

    return data;
}


function showMessage(element, message, type) {
    element.textContent = message;
    element.className = "message-box";

    if (type === "success") {
        element.classList.add("message-success");
    } else {
        element.classList.add("message-error");
    }
}


function updateRecipientFields() {
    const type = recipientType.value;

    studentField.hidden = type !== "student";
    applicantField.hidden = type !== "applicant";

    registrationInput.required = type === "student";
    applicationInput.required = type === "applicant";
}


recipientType.addEventListener("change", updateRecipientFields);

updateRecipientFields();


communicationForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const type = recipientType.value;
    const subject = document.getElementById("message-subject").value.trim();
    const message = document.getElementById("message-content").value.trim();
    const notificationType = document.getElementById("notification-type").value;

    if (!subject || !message) {
        showMessage(sendMessage, "Please enter a subject and message.", "error");
        return;
    }

    let endpoint = "";

    if (type === "student") {
        const registrationNumber = registrationInput.value.trim();

        if (!registrationNumber) {
            showMessage(sendMessage, "Enter a student registration number.", "error");
            return;
        }

        endpoint = `${API_BASE}/student/${encodeURIComponent(registrationNumber)}`;

    } else if (type === "applicant") {
        const applicationNumber = applicationInput.value.trim();

        if (!applicationNumber) {
            showMessage(sendMessage, "Enter an application number.", "error");
            return;
        }

        endpoint = `${API_BASE}/applicant/${encodeURIComponent(applicationNumber)}`;

    } else {
        endpoint = `${API_BASE}/broadcast/students`;
    }

    const payload = {
        subject: subject,
        message: message,
        notification_type: notificationType
    };

    sendButton.disabled = true;
    sendButton.textContent = "Processing...";

    sendMessage.className = "message-box";
    sendMessage.textContent = "";

    try {
        const result = await apiRequest(endpoint, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        if (result.notification) {
            const notification = result.notification;

            showMessage(
                sendMessage,
                `Notification processed. Delivery status: ${notification.status}.`,
                notification.status === "sent" ? "success" : "error"
            );

        } else if (result.results) {
            const stats = result.results;

            showMessage(
                sendMessage,
                `Broadcast processed: ${stats.processed} recipients, ${stats.sent} sent, ${stats.failed} failed, ${stats.pending} pending.`,
                stats.failed === 0 ? "success" : "error"
            );

        } else {
            showMessage(sendMessage, result.message || "Notification processed.", "success");
        }

        communicationForm.reset();
        updateRecipientFields();

        currentOffset = 0;
        await loadHistory();

    } catch (error) {
        showMessage(sendMessage, error.message, "error");

    } finally {
        sendButton.disabled = false;
        sendButton.textContent = "Send Notification";
    }
});


function formatDate(value) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleString();
}


function createCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value || "-";
    return cell;
}


function createStatusCell(status) {
    const cell = document.createElement("td");
    const badge = document.createElement("span");

    badge.className = "status";

    const normalized = (status || "").toLowerCase();

    if (normalized === "sent") {
        badge.classList.add("status-sent");
    } else if (normalized === "failed") {
        badge.classList.add("status-failed");
    } else if (normalized === "pending") {
        badge.classList.add("status-pending");
    } else {
        badge.classList.add("status-other");
    }

    badge.textContent = status || "Unknown";
    cell.appendChild(badge);

    return cell;
}


async function loadHistory() {
    historyMessage.textContent = "Loading notification history...";
    historyBody.replaceChildren();

    const status = document.getElementById("history-status").value;
    const notificationType = document.getElementById("history-type").value;

    const params = new URLSearchParams({
        limit: String(pageLimit),
        offset: String(currentOffset)
    });

    if (status) {
        params.set("status", status);
    }

    if (notificationType) {
        params.set("notification_type", notificationType);
    }

    try {
        const result = await apiRequest(
            `${API_BASE}/history?${params.toString()}`
        );

        currentTotal = result.total || 0;

        document.getElementById("total-count").textContent = currentTotal;

        const notifications = result.notifications || [];

        let sent = 0;
        let failed = 0;
        let pending = 0;

        notifications.forEach(item => {
            if (item.status === "sent") sent++;
            if (item.status === "failed") failed++;
            if (item.status === "pending") pending++;
        });

        document.getElementById("sent-count").textContent = sent;
        document.getElementById("failed-count").textContent = failed;
        document.getElementById("pending-count").textContent = pending;

        if (notifications.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 7;
            cell.textContent = "No notifications found.";

            row.appendChild(cell);
            historyBody.appendChild(row);

        } else {
            notifications.forEach(item => {
                const row = document.createElement("tr");

                row.appendChild(createCell(item.id));
                row.appendChild(createCell(item.recipient_name));
                row.appendChild(createCell(item.recipient_email));
                row.appendChild(createCell(item.subject));
                row.appendChild(createCell(item.notification_type));
                row.appendChild(createStatusCell(item.status));
                row.appendChild(createCell(formatDate(item.created_at)));

                historyBody.appendChild(row);
            });
        }

        historyMessage.textContent = `${currentTotal} notification records found.`;

        updatePagination();

    } catch (error) {
        historyMessage.textContent = error.message;

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 7;
        cell.textContent = "Unable to load notification history.";

        row.appendChild(cell);
        historyBody.appendChild(row);
    }
}


function updatePagination() {
    const currentPage = Math.floor(currentOffset / pageLimit) + 1;
    const totalPages = Math.max(1, Math.ceil(currentTotal / pageLimit));

    document.getElementById("page-information").textContent =
        `Page ${currentPage} of ${totalPages}`;

    document.getElementById("previous-button").disabled =
        currentOffset === 0;

    document.getElementById("next-button").disabled =
        currentOffset + pageLimit >= currentTotal;
}


document.getElementById("filter-button").addEventListener("click", async function() {
    currentOffset = 0;
    await loadHistory();
});


document.getElementById("refresh-button").addEventListener("click", loadHistory);


document.getElementById("previous-button").addEventListener("click", async function() {
    if (currentOffset >= pageLimit) {
        currentOffset -= pageLimit;
        await loadHistory();
    }
});


document.getElementById("next-button").addEventListener("click", async function() {
    if (currentOffset + pageLimit < currentTotal) {
        currentOffset += pageLimit;
        await loadHistory();
    }
});


if (adminToken) {
    loadHistory();
}
