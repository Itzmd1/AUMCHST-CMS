"use strict";

// ==========================================
// AUMCHST ACADEMIC CALENDAR MANAGEMENT
// ==========================================

const API = "/academic-calendar";

const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("calendar-form");
const message = document.getElementById("calendar-message");
const recordsMessage = document.getElementById("records-message");
const tableBody = document.getElementById("calendar-table-body");

const titleInput = document.getElementById("event-title");
const typeInput = document.getElementById("event-type");
const startInput = document.getElementById("start-date");
const endInput = document.getElementById("end-date");
const sessionInput = document.getElementById("academic-session");
const semesterInput = document.getElementById("semester");
const descriptionInput = document.getElementById("event-description");
const statusInput = document.getElementById("event-status");

const saveButton = document.getElementById("save-event-button");
const cancelButton = document.getElementById("cancel-edit-button");
const statusField = document.getElementById("status-field");
const formTitle = document.getElementById("form-title");

let events = [];
let editingId = null;


// ==========================================
// AUTHENTICATION
// ==========================================

function getHeaders() {
    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}


// ==========================================
// API REQUEST
// ==========================================

async function apiRequest(url, options = {}) {

    const response = await fetch(url, {
        ...options,
        headers: {
            ...getHeaders(),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || "Request failed"
        );
    }

    return data;
}


// ==========================================
// RESET FORM
// ==========================================

function resetForm() {

    form.reset();

    editingId = null;

    formTitle.textContent = "Create Academic Event";
    saveButton.textContent = "Save Event";

    cancelButton.hidden = true;
    statusField.hidden = true;

    message.textContent = "";
}


// ==========================================
// CREATE OR UPDATE EVENT
// ==========================================

form.addEventListener("submit", async function(event) {

    event.preventDefault();

    const payload = {
        title: titleInput.value.trim(),
        event_type: typeInput.value,
        start_date: startInput.value,
        end_date: endInput.value,
        academic_session: sessionInput.value.trim(),
        semester: semesterInput.value || null,
        description: descriptionInput.value.trim() || null
    };

    if (payload.end_date < payload.start_date) {
        message.textContent =
            "End date cannot be earlier than start date.";

        message.style.color = "red";
        return;
    }

    if (editingId !== null) {
        payload.status = statusInput.value;
    }

    const wasEditing = editingId !== null;

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {

        let response;

        if (editingId !== null) {

            response = await apiRequest(
                `${API}/${editingId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(payload)
                }
            );

            message.textContent =
                "Academic event updated successfully.";

        } else {

            response = await apiRequest(
                `${API}/`,
                {
                    method: "POST",
                    body: JSON.stringify(payload)
                }
            );

            message.textContent =
                "Academic event created successfully.";
        }

        message.style.color = "green";

        resetForm();

        await loadEvents();

    } catch (error) {

        message.textContent = error.message;
        message.style.color = "red";

    } finally {

        saveButton.disabled = false;
        saveButton.textContent =
            wasEditing ? "Update Event" : "Save Event";

    }

});


// ==========================================
// LOAD EVENTS
// ==========================================

async function loadEvents() {

    recordsMessage.textContent = "Loading events...";

    try {

        events = await apiRequest(`${API}/`);

        const session =
            document.getElementById("session-filter").value
                .trim()
                .toLowerCase();

        let filteredEvents = events;

        if (session) {
            filteredEvents = events.filter(item =>
                item.academic_session.toLowerCase().includes(session)
            );
        }

        displayEvents(filteredEvents);

        recordsMessage.textContent =
            `${filteredEvents.length} event(s) displayed.`;

    } catch (error) {

        recordsMessage.textContent =
            "Unable to load events: " + error.message;

    }

}


// ==========================================
// DISPLAY EVENTS
// ==========================================

function displayEvents(data) {

    tableBody.innerHTML = "";

    if (!data.length) {

        tableBody.innerHTML = `
            <tr>
                <td colspan="8">No academic events found.</td>
            </tr>
        `;

        return;
    }

    data.forEach(item => {

        const row = document.createElement("tr");

        const values = [
            item.title,
            item.event_type,
            item.start_date,
            item.end_date,
            item.academic_session,
            item.semester || "---",
            item.status
        ];

        values.forEach(value => {

            const cell = document.createElement("td");
            cell.textContent = value ?? "---";
            row.appendChild(cell);

        });

        const actions = document.createElement("td");
        actions.className = "calendar-actions";

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "edit-button";

        editButton.addEventListener("click", () => {
            editEvent(item.id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-button";

        deleteButton.addEventListener("click", () => {
            deleteEvent(item.id);
        });

        actions.appendChild(editButton);
        actions.appendChild(deleteButton);

        row.appendChild(actions);

        tableBody.appendChild(row);

    });

}


// ==========================================
// EDIT EVENT
// ==========================================

function editEvent(eventId) {

    const item = events.find(
        event => Number(event.id) === Number(eventId)
    );

    if (!item) {
        message.textContent = "Event not found.";
        message.style.color = "red";
        return;
    }

    editingId = item.id;

    titleInput.value = item.title;
    typeInput.value = item.event_type;
    startInput.value = item.start_date;
    endInput.value = item.end_date;
    sessionInput.value = item.academic_session;
    semesterInput.value = item.semester || "";
    descriptionInput.value = item.description || "";
    statusInput.value = item.status || "scheduled";

    formTitle.textContent = "Update Academic Event";
    saveButton.textContent = "Update Event";

    cancelButton.hidden = false;
    statusField.hidden = false;

    message.textContent = "Editing selected event.";
    message.style.color = "#047857";

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}


// ==========================================
// DELETE EVENT
// ==========================================

async function deleteEvent(eventId) {

    const confirmed = confirm(
        "Are you sure you want to delete this academic event?"
    );

    if (!confirmed) return;

    try {

        await apiRequest(`${API}/${eventId}`, {
            method: "DELETE"
        });

        recordsMessage.textContent =
            "Academic event deleted successfully.";

        recordsMessage.style.color = "green";

        await loadEvents();

        if (editingId === eventId) {
            resetForm();
        }

    } catch (error) {

        recordsMessage.textContent =
            "Unable to delete event: " + error.message;

        recordsMessage.style.color = "red";

    }

}


// ==========================================
// BUTTON EVENTS
// ==========================================

document.getElementById("load-events-button")
    .addEventListener("click", loadEvents);

cancelButton.addEventListener("click", resetForm);


// ==========================================
// INITIALIZE
// ==========================================

async function initializeCalendar() {

    if (!token) {

        message.textContent =
            "Please log in as an administrator.";

        message.style.color = "red";
        return;
    }

    await loadEvents();

}

initializeCalendar();
