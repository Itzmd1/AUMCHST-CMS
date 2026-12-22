"use strict";

// ==========================================
// AUMCHST HOSTEL MANAGEMENT
// ==========================================

const HOSTEL_API = "/hostel";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

let hostels = [];
let rooms = [];
let allocations = [];
let students = [];
let editingHostelId = null;

const $ = id => document.getElementById(id);


// ==========================================
// API HELPERS
// ==========================================

async function apiRequest(url, options = {}) {
    const headers = {
        ...(options.body ? {"Content-Type": "application/json"} : {}),
        ...(ADMIN_TOKEN ? {"Authorization": `Bearer ${ADMIN_TOKEN}`} : {}),
        ...(options.headers || {})
    };

    const response = await fetch(url, {
        ...options,
        headers
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || "Request failed."
        );
    }

    return data;
}


// ==========================================
// MESSAGE
// ==========================================

function showMessage(message, type = "success") {
    $("hostel-message").textContent = message;

    $("hostel-message").style.color =
        type === "error" ? "#b00020" : "#087443";

    $("hostel-message").style.background =
        type === "error" ? "#ffe8e8" : "#e7f6ed";

    $("hostel-message").scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
}


// ==========================================
// SAFE TEXT
// ==========================================

function safeText(value) {
    return String(value ?? "---");
}


// ==========================================
// HOSTEL FORM
// ==========================================

$("hostel-form").addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("hostel-save-button");
    button.disabled = true;

    try {
        const data = {
            hostel_name: $("hostel-name").value.trim(),
            gender: $("hostel-gender").value,
            location: $("hostel-location").value.trim() || null,
            total_rooms: Number($("hostel-total-rooms").value)
        };

        let result;

        if (editingHostelId) {
            result = await apiRequest(
                `${HOSTEL_API}/hostels/${editingHostelId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(data)
                }
            );
        } else {
            result = await apiRequest(
                `${HOSTEL_API}/hostels`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );
        }

        showMessage(result.message || "Hostel saved successfully.");

        resetHostelForm();

        await loadHostels();
        await loadHostelSummary();

    } catch (error) {
        showMessage(error.message, "error");
    } finally {
        button.disabled = false;
    }
});


function resetHostelForm() {
    $("hostel-form").reset();

    editingHostelId = null;

    $("hostel-form-title").textContent = "Register New Hostel";
    $("hostel-save-button").textContent = "Register Hostel";
    $("hostel-cancel-edit").style.display = "none";
}


$("hostel-cancel-edit").addEventListener(
    "click",
    resetHostelForm
);


// ==========================================
// LOAD HOSTELS
// ==========================================

async function loadHostels() {
    const status = $("hostel-status-filter").value;

    const params = new URLSearchParams();

    if (status) {
        params.set("status", status);
    }

    $("hostels-table").innerHTML =
        '<tr><td colspan="6">Loading hostels...</td></tr>';

    try {
        hostels = await apiRequest(
            `${HOSTEL_API}/hostels?${params.toString()}`
        );

        displayHostels(hostels);
        populateHostelDropdowns();

    } catch (error) {
        $("hostels-table").innerHTML =
            `<tr><td colspan="6">${safeText(error.message)}</td></tr>`;

        showMessage(error.message, "error");
    }
}


function displayHostels(records) {
    const tbody = $("hostels-table");
    tbody.innerHTML = "";

    if (!records.length) {
        tbody.innerHTML =
            '<tr><td colspan="6">No hostels found.</td></tr>';
        return;
    }

    records.forEach(hostel => {
        const row = document.createElement("tr");

        const values = [
            hostel.hostel_name,
            hostel.gender,
            hostel.location,
            hostel.total_rooms,
            hostel.status
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = safeText(value);
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.className = "hostel-actions";

        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.type = "button";
        edit.addEventListener("click", () => editHostel(hostel.id));

        const toggle = document.createElement("button");
        toggle.textContent =
            hostel.status === "active" ? "Deactivate" : "Activate";

        toggle.type = "button";
        toggle.addEventListener(
            "click",
            () => toggleHostel(hostel)
        );

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.type = "button";
        remove.addEventListener(
            "click",
            () => deleteHostel(hostel)
        );

        actions.append(edit, toggle, remove);
        row.appendChild(actions);

        tbody.appendChild(row);
    });
}


function editHostel(hostelId) {
    const hostel = hostels.find(item => item.id === hostelId);

    if (!hostel) return;

    editingHostelId = hostel.id;

    $("hostel-name").value = hostel.hostel_name;
    $("hostel-gender").value = hostel.gender;
    $("hostel-location").value = hostel.location || "";
    $("hostel-total-rooms").value = hostel.total_rooms || 0;

    $("hostel-form-title").textContent = "Update Hostel";
    $("hostel-save-button").textContent = "Update Hostel";
    $("hostel-cancel-edit").style.display = "inline-block";

    $("hostel-form-title").scrollIntoView({
        behavior: "smooth"
    });
}


async function toggleHostel(hostel) {
    const newStatus =
        hostel.status === "active" ? "inactive" : "active";

    if (!confirm(`Change hostel status to ${newStatus}?`)) return;

    try {
        const result = await apiRequest(
            `${HOSTEL_API}/hostels/${hostel.id}`,
            {
                method: "PUT",
                body: JSON.stringify({status: newStatus})
            }
        );

        showMessage(result.message);
        await refreshHostelData();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


async function deleteHostel(hostel) {
    if (!confirm(`Delete ${hostel.hostel_name}?`)) return;

    try {
        const result = await apiRequest(
            `${HOSTEL_API}/hostels/${hostel.id}`,
            {method: "DELETE"}
        );

        showMessage(result.message);
        await refreshHostelData();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


// ==========================================
// HOSTEL DROPDOWNS
// ==========================================

function populateHostelDropdowns() {
    const roomHostel = $("room-hostel");
    const filter = $("room-hostel-filter");

    const selectedRoomHostel = roomHostel.value;
    const selectedFilter = filter.value;

    roomHostel.innerHTML =
        '<option value="">Select Hostel</option>';

    filter.innerHTML =
        '<option value="">All Hostels</option>';

    hostels.forEach(hostel => {
        const option1 = document.createElement("option");
        option1.value = hostel.id;
        option1.textContent = hostel.hostel_name;

        if (hostel.status !== "active") {
            option1.disabled = true;
        }

        roomHostel.appendChild(option1);

        const option2 = document.createElement("option");
        option2.value = hostel.id;
        option2.textContent = hostel.hostel_name;

        filter.appendChild(option2);
    });

    roomHostel.value = selectedRoomHostel;
    filter.value = selectedFilter;
}


// ==========================================
// ROOM REGISTRATION
// ==========================================

$("room-form").addEventListener("submit", async event => {
    event.preventDefault();

    try {
        const data = {
            hostel_id: Number($("room-hostel").value),
            room_number: $("room-number").value.trim(),
            capacity: Number($("room-capacity").value)
        };

        const result = await apiRequest(
            `${HOSTEL_API}/rooms`,
            {
                method: "POST",
                body: JSON.stringify(data)
            }
        );

        $("room-form").reset();

        showMessage(result.message);

        await loadRooms();
        await loadHostelSummary();

    } catch (error) {
        showMessage(error.message, "error");
    }
});


// ==========================================
// LOAD ROOMS
// ==========================================

async function loadRooms() {
    const hostelId = $("room-hostel-filter").value;

    const params = new URLSearchParams();

    if (hostelId) {
        params.set("hostel_id", hostelId);
    }

    $("rooms-table").innerHTML =
        '<tr><td colspan="7">Loading rooms...</td></tr>';

    try {
        rooms = await apiRequest(
            `${HOSTEL_API}/rooms?${params.toString()}`
        );

        displayRooms(rooms);
        populateRoomDropdown();

    } catch (error) {
        $("rooms-table").innerHTML =
            `<tr><td colspan="7">${safeText(error.message)}</td></tr>`;

        showMessage(error.message, "error");
    }
}


function displayRooms(records) {
    const tbody = $("rooms-table");
    tbody.innerHTML = "";

    if (!records.length) {
        tbody.innerHTML =
            '<tr><td colspan="7">No rooms found.</td></tr>';
        return;
    }

    records.forEach(room => {
        const row = document.createElement("tr");

        const values = [
            room.hostel_name,
            room.room_number,
            room.capacity,
            room.occupied_spaces,
            room.available_spaces,
            room.status
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = safeText(value);
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.className = "hostel-actions";

        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.type = "button";
        edit.addEventListener("click", () => editRoom(room));

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.type = "button";
        remove.addEventListener("click", () => deleteRoom(room));

        actions.append(edit, remove);
        row.appendChild(actions);

        tbody.appendChild(row);
    });
}


async function editRoom(room) {
    const capacityInput = prompt(
        "Enter new room capacity:",
        room.capacity
    );

    if (capacityInput === null) return;

    const capacity = Number(capacityInput);

    if (!Number.isInteger(capacity) || capacity < room.occupied_spaces) {
        showMessage(
            "Capacity must be a whole number not below occupied spaces.",
            "error"
        );
        return;
    }

    const roomNumber = prompt(
        "Enter room number:",
        room.room_number
    );

    if (roomNumber === null || !roomNumber.trim()) return;

    try {
        const result = await apiRequest(
            `${HOSTEL_API}/rooms/${room.id}`,
            {
                method: "PUT",
                body: JSON.stringify({
                    capacity,
                    room_number: roomNumber.trim()
                })
            }
        );

        showMessage(result.message);
        await loadRooms();
        await loadHostelSummary();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


async function deleteRoom(room) {
    if (!confirm(`Delete room ${room.room_number}?`)) return;

    try {
        const result = await apiRequest(
            `${HOSTEL_API}/rooms/${room.id}`,
            {method: "DELETE"}
        );

        showMessage(result.message);

        await loadRooms();
        await loadHostelSummary();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


// ==========================================
// AVAILABLE ROOM DROPDOWN
// ==========================================

function populateRoomDropdown() {
    const select = $("allocation-room");
    const previous = select.value;

    select.innerHTML =
        '<option value="">Select Available Room</option>';

    rooms.forEach(room => {
        if (
            room.available_spaces <= 0 ||
            room.status === "maintenance"
        ) {
            return;
        }

        const option = document.createElement("option");

        option.value = room.id;

        option.textContent =
            `${room.hostel_name} - Room ${room.room_number} ` +
            `(${room.available_spaces} spaces available)`;

        select.appendChild(option);
    });

    select.value = previous;
}


// ==========================================
// STUDENT DROPDOWN
// ==========================================

async function loadStudents() {
    const select = $("allocation-student");

    select.innerHTML =
        '<option value="">Loading students...</option>';

    try {
        let result = await apiRequest("/student-management/");

        if (!Array.isArray(result)) {
            result = result.students || result.data || [];
        }

        students = result;

        select.innerHTML =
            '<option value="">Select Student</option>';

        students.forEach(student => {
            const option = document.createElement("option");

            option.value = student.id;

            option.textContent =
                `${student.registration_number || student.id} - ` +
                `${student.full_name}`;

            select.appendChild(option);
        });

    } catch (error) {
        select.innerHTML =
            '<option value="">Unable to load students</option>';

        console.error("Student loading error:", error);
    }
}


// ==========================================
// STUDENT ALLOCATION
// ==========================================

$("allocation-form").addEventListener(
    "submit",
    async event => {
        event.preventDefault();

        try {
            const data = {
                student_id: Number($("allocation-student").value),
                room_id: Number($("allocation-room").value),
                allocation_date: $("allocation-date").value
            };

            const result = await apiRequest(
                `${HOSTEL_API}/allocations`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );

            $("allocation-form").reset();

            showMessage(result.message);

            await loadAllocations();
            await loadRooms();
            await loadHostelSummary();

        } catch (error) {
            showMessage(error.message, "error");
        }
    }
);


// ==========================================
// ALLOCATION RECORDS
// ==========================================

async function loadAllocations() {
    const status = $("allocation-status-filter").value;

    const params = new URLSearchParams();

    if (status) {
        params.set("status", status);
    }

    $("allocations-table").innerHTML =
        '<tr><td colspan="8">Loading allocations...</td></tr>';

    try {
        allocations = await apiRequest(
            `${HOSTEL_API}/allocations?${params.toString()}`
        );

        displayAllocations(allocations);

    } catch (error) {
        $("allocations-table").innerHTML =
            `<tr><td colspan="8">${safeText(error.message)}</td></tr>`;

        showMessage(error.message, "error");
    }
}


function displayAllocations(records) {
    const tbody = $("allocations-table");
    tbody.innerHTML = "";

    if (!records.length) {
        tbody.innerHTML =
            '<tr><td colspan="8">No allocation records found.</td></tr>';
        return;
    }

    records.forEach(allocation => {
        const row = document.createElement("tr");

        const values = [
            allocation.registration_number,
            allocation.student_name,
            allocation.hostel_name,
            allocation.room_number,
            allocation.allocation_date,
            allocation.checkout_date || "---",
            allocation.status
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = safeText(value);
            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.className = "hostel-actions";

        if (allocation.status === "active") {
            const checkout = document.createElement("button");

            checkout.type = "button";
            checkout.textContent = "Checkout";

            checkout.addEventListener(
                "click",
                () => checkoutStudent(allocation)
            );

            actions.appendChild(checkout);
        } else {
            actions.textContent = "---";
        }

        row.appendChild(actions);
        tbody.appendChild(row);
    });
}


async function checkoutStudent(allocation) {
    if (!confirm(
        `Checkout ${allocation.student_name} from room ${allocation.room_number}?`
    )) {
        return;
    }

    const today = new Date().toISOString().slice(0, 10);

    const checkoutDate = prompt(
        "Enter checkout date (YYYY-MM-DD):",
        today
    );

    if (!checkoutDate) return;

    try {
        const params = new URLSearchParams({
            checkout_date: checkoutDate
        });

        const result = await apiRequest(
            `${HOSTEL_API}/allocations/${allocation.id}/checkout?${params}`,
            {method: "POST"}
        );

        showMessage(result.message);

        await loadAllocations();
        await loadRooms();
        await loadHostelSummary();

    } catch (error) {
        showMessage(error.message, "error");
    }
}


// ==========================================
// HOSTEL SUMMARY
// ==========================================

async function loadHostelSummary() {
    try {
        const summary = await apiRequest(
            `${HOSTEL_API}/summary`
        );

        $("total-hostels").textContent =
            summary.total_hostels ?? 0;

        $("active-hostels").textContent =
            summary.active_hostels ?? 0;

        $("total-rooms").textContent =
            summary.total_rooms ?? 0;

        $("total-capacity").textContent =
            summary.total_capacity ?? 0;

        $("occupied-spaces").textContent =
            summary.occupied_spaces ?? 0;

        $("available-spaces").textContent =
            summary.available_spaces ?? 0;

        $("active-allocations").textContent =
            summary.active_allocations ?? 0;

    } catch (error) {
        console.error("Hostel summary:", error);
    }
}


// ==========================================
// REFRESH ALL HOSTEL DATA
// ==========================================

async function refreshHostelData() {
    await loadHostels();
    await loadRooms();
    await loadAllocations();
    await loadHostelSummary();
}


// ==========================================
// EVENT LISTENERS
// ==========================================

$("refresh-hostels").addEventListener(
    "click",
    loadHostels
);

$("hostel-status-filter").addEventListener(
    "change",
    loadHostels
);

$("refresh-rooms").addEventListener(
    "click",
    loadRooms
);

$("room-hostel-filter").addEventListener(
    "change",
    loadRooms
);

$("refresh-allocations").addEventListener(
    "click",
    loadAllocations
);

$("allocation-status-filter").addEventListener(
    "change",
    loadAllocations
);


// ==========================================
// INITIAL LOAD
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {

    if (!ADMIN_TOKEN) {
        showMessage(
            "Admin session not found. Please log in again.",
            "error"
        );
        return;
    }

    $("allocation-date").value =
        new Date().toISOString().slice(0, 10);

    await loadHostels();
    await loadRooms();
    await loadStudents();
    await loadAllocations();
    await loadHostelSummary();

});
