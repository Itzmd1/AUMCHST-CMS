"use strict";

// ==========================================
// AUMCHST TRANSPORT MANAGEMENT
// ==========================================

const TRANSPORT_API = "/transport";
const TRANSPORT_TOKEN = sessionStorage.getItem("aum_admin_token");

let transportVehicles = [];
let transportRoutes = [];
let studentTransportRecords = [];
let transportStudents = [];

const transport$ = id => document.getElementById(id);


// ==========================================
// API REQUEST
// ==========================================

async function transportRequest(url, options = {}) {
    const headers = {
        "Authorization": `Bearer ${TRANSPORT_TOKEN}`,
        ...(options.headers || {})
    };

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    const text = await response.text();

    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { detail: text };
    }

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || `Request failed (${response.status})`
        );
    }

    return data;
}


// ==========================================
// MESSAGES
// ==========================================

function transportMessage(message, type = "success") {
    const box = transport$("transportMessage");

    box.textContent = message;
    box.className = "message " +
        (type === "error" ? "error-message" : "success-message");

    box.style.display = "block";

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    setTimeout(() => {
        box.style.display = "none";
    }, 5000);
}


function escapeTransportHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}


function money(value) {
    return Number(value || 0).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


function getList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.results)) return data.results;
    return [];
}


// ==========================================
// SUMMARY
// ==========================================

async function loadTransportSummary() {
    const data = await transportRequest(
        `${TRANSPORT_API}/summary`
    );

    transport$("totalVehicles").textContent = data.total_vehicles ?? 0;
    transport$("activeVehicles").textContent = data.active_vehicles ?? 0;
    transport$("totalRoutes").textContent = data.total_routes ?? 0;
    transport$("activeRoutes").textContent = data.active_routes ?? 0;
    transport$("totalRegistrations").textContent = data.total_registrations ?? 0;
    transport$("activeRegistrations").textContent = data.active_registrations ?? 0;
}


// ==========================================
// VEHICLES
// ==========================================

async function loadVehicles() {
    transportVehicles = getList(
        await transportRequest(`${TRANSPORT_API}/vehicles`)
    );

    renderVehicles();
    populateTransportVehicleOptions();
}


function renderVehicles() {
    const tbody = transport$("vehiclesTable");

    if (!transportVehicles.length) {
        tbody.innerHTML =
            '<tr><td colspan="7">No vehicles registered.</td></tr>';
        return;
    }

    tbody.innerHTML = transportVehicles.map(vehicle => `
        <tr>
            <td>${escapeTransportHTML(vehicle.vehicle_number)}</td>
            <td>${escapeTransportHTML(vehicle.registration_number)}</td>
            <td>${escapeTransportHTML(vehicle.vehicle_type)}</td>
            <td>${escapeTransportHTML(vehicle.capacity)}</td>
            <td>${escapeTransportHTML(vehicle.driver_name || "-")}</td>
            <td>${escapeTransportHTML(vehicle.status)}</td>
            <td>
                <div class="table-actions">
                    <button class="action-button"
                        onclick="editVehicle(${vehicle.id})">Edit</button>
                    <button class="action-button danger-button"
                        onclick="deleteVehicle(${vehicle.id})">Delete</button>
                </div>
            </td>
        </tr>
    `).join("");
}


transport$("vehicleForm").addEventListener("submit", async event => {
    event.preventDefault();

    const id = transport$("vehicleId").value;

    const payload = {
        vehicle_number: transport$("vehicleNumber").value.trim(),
        registration_number: transport$("registrationNumber").value.trim(),
        vehicle_type: transport$("vehicleType").value.trim(),
        brand: transport$("vehicleBrand").value.trim() || null,
        model: transport$("vehicleModel").value.trim() || null,
        capacity: Number(transport$("vehicleCapacity").value),
        driver_name: transport$("driverName").value.trim() || null,
        driver_phone: transport$("driverPhone").value.trim() || null,
        status: transport$("vehicleStatus").value
    };

    try {
        await transportRequest(
            id
                ? `${TRANSPORT_API}/vehicles/${id}`
                : `${TRANSPORT_API}/vehicles`,
            {
                method: id ? "PUT" : "POST",
                body: JSON.stringify(payload)
            }
        );

        resetVehicleForm();
        await loadVehicles();
        await loadTransportSummary();

        transportMessage(
            id ? "Vehicle updated successfully." : "Vehicle registered successfully."
        );
    } catch (error) {
        transportMessage(error.message, "error");
    }
});


function editVehicle(id) {
    const vehicle = transportVehicles.find(v => v.id === id);
    if (!vehicle) return;

    transport$("vehicleId").value = vehicle.id;
    transport$("vehicleNumber").value = vehicle.vehicle_number || "";
    transport$("registrationNumber").value = vehicle.registration_number || "";
    transport$("vehicleType").value = vehicle.vehicle_type || "";
    transport$("vehicleBrand").value = vehicle.brand || "";
    transport$("vehicleModel").value = vehicle.model || "";
    transport$("vehicleCapacity").value = vehicle.capacity || "";
    transport$("driverName").value = vehicle.driver_name || "";
    transport$("driverPhone").value = vehicle.driver_phone || "";
    transport$("vehicleStatus").value = vehicle.status || "active";

    transport$("vehicleSubmitButton").textContent = "Update Vehicle";

    transport$("vehicleForm").scrollIntoView({
        behavior: "smooth"
    });
}


function resetVehicleForm() {
    transport$("vehicleForm").reset();
    transport$("vehicleId").value = "";
    transport$("vehicleSubmitButton").textContent = "Save Vehicle";
}


async function deleteVehicle(id) {
    if (!confirm("Are you sure you want to delete this vehicle?")) return;

    try {
        await transportRequest(
            `${TRANSPORT_API}/vehicles/${id}`,
            { method: "DELETE" }
        );

        await loadVehicles();
        await loadTransportSummary();

        transportMessage("Vehicle deleted successfully.");
    } catch (error) {
        transportMessage(error.message, "error");
    }
}


// ==========================================
// ROUTES
// ==========================================

async function loadTransportRoutes() {
    transportRoutes = getList(
        await transportRequest(`${TRANSPORT_API}/routes`)
    );

    renderTransportRoutes();
    populateTransportRouteOptions();
}


function renderTransportRoutes() {
    const tbody = transport$("routesTable");

    if (!transportRoutes.length) {
        tbody.innerHTML =
            '<tr><td colspan="6">No transport routes registered.</td></tr>';
        return;
    }

    tbody.innerHTML = transportRoutes.map(route => `
        <tr>
            <td>${escapeTransportHTML(route.route_name)}</td>
            <td>${escapeTransportHTML(route.departure_location)}</td>
            <td>${escapeTransportHTML(route.destination)}</td>
            <td>₦${money(route.transport_fee)}</td>
            <td>${escapeTransportHTML(route.status)}</td>
            <td>
                <div class="table-actions">
                    <button class="action-button"
                        onclick="editTransportRoute(${route.id})">Edit</button>
                    <button class="action-button danger-button"
                        onclick="deleteTransportRoute(${route.id})">Delete</button>
                </div>
            </td>
        </tr>
    `).join("");
}


transport$("routeForm").addEventListener("submit", async event => {
    event.preventDefault();

    const id = transport$("routeId").value;

    const payload = {
        route_name: transport$("routeName").value.trim(),
        departure_location: transport$("departureLocation").value.trim(),
        destination: transport$("routeDestination").value.trim(),
        transport_fee: Number(transport$("transportFee").value),
        status: transport$("routeStatus").value
    };

    try {
        await transportRequest(
            id
                ? `${TRANSPORT_API}/routes/${id}`
                : `${TRANSPORT_API}/routes`,
            {
                method: id ? "PUT" : "POST",
                body: JSON.stringify(payload)
            }
        );

        resetRouteForm();
        await loadTransportRoutes();
        await loadTransportSummary();

        transportMessage(
            id ? "Transport route updated." : "Transport route created."
        );
    } catch (error) {
        transportMessage(error.message, "error");
    }
});


function editTransportRoute(id) {
    const route = transportRoutes.find(r => r.id === id);
    if (!route) return;

    transport$("routeId").value = route.id;
    transport$("routeName").value = route.route_name || "";
    transport$("departureLocation").value = route.departure_location || "";
    transport$("routeDestination").value = route.destination || "";
    transport$("transportFee").value = route.transport_fee || 0;
    transport$("routeStatus").value = route.status || "active";

    transport$("routeSubmitButton").textContent = "Update Route";

    transport$("routeForm").scrollIntoView({
        behavior: "smooth"
    });
}


function resetRouteForm() {
    transport$("routeForm").reset();
    transport$("routeId").value = "";
    transport$("routeSubmitButton").textContent = "Save Route";
}


async function deleteTransportRoute(id) {
    if (!confirm("Are you sure you want to delete this route?")) return;

    try {
        await transportRequest(
            `${TRANSPORT_API}/routes/${id}`,
            { method: "DELETE" }
        );

        await loadTransportRoutes();
        await loadTransportSummary();

        transportMessage("Transport route deleted.");
    } catch (error) {
        transportMessage(error.message, "error");
    }
}


// ==========================================
// STUDENT AND VEHICLE OPTIONS
// ==========================================

async function loadTransportStudents() {
    const data = await transportRequest("/student-management/");
    transportStudents = getList(data);

    const select = transport$("transportStudent");

    select.innerHTML =
        '<option value="">Select Student</option>';

    transportStudents.forEach(student => {
        const id = student.id;
        const registration = student.registration_number || "";
        const name = student.full_name || student.student_name || "Student";

        select.insertAdjacentHTML("beforeend", `
            <option value="${id}">
                ${escapeTransportHTML(registration)} -
                ${escapeTransportHTML(name)}
            </option>
        `);
    });
}


function populateTransportVehicleOptions() {
    const select = transport$("transportVehicle");
    const selected = select.value;

    select.innerHTML =
        '<option value="">Select Vehicle (Optional)</option>';

    transportVehicles
        .filter(vehicle => vehicle.status === "active")
        .forEach(vehicle => {
            select.insertAdjacentHTML("beforeend", `
                <option value="${vehicle.id}">
                    ${escapeTransportHTML(vehicle.vehicle_number)}
                    - Capacity: ${escapeTransportHTML(vehicle.capacity)}
                </option>
            `);
        });

    if (selected) select.value = selected;
}


function populateTransportRouteOptions() {
    const select = transport$("transportRoute");
    const selected = select.value;

    select.innerHTML =
        '<option value="">Select Route</option>';

    transportRoutes
        .filter(route => route.status === "active")
        .forEach(route => {
            select.insertAdjacentHTML("beforeend", `
                <option value="${route.id}">
                    ${escapeTransportHTML(route.route_name)}
                    - ₦${money(route.transport_fee)}
                </option>
            `);
        });

    if (selected) select.value = selected;
}


// ==========================================
// STUDENT TRANSPORT REGISTRATION
// ==========================================

transport$("studentTransportForm").addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        student_id: Number(transport$("transportStudent").value),
        route_id: Number(transport$("transportRoute").value),
        vehicle_id: transport$("transportVehicle").value
            ? Number(transport$("transportVehicle").value)
            : null,
        academic_session: transport$("transportSession").value.trim(),
        status: "active"
    };

    try {
        await transportRequest(
            `${TRANSPORT_API}/registrations`,
            {
                method: "POST",
                body: JSON.stringify(payload)
            }
        );

        transport$("studentTransportForm").reset();

        await loadStudentTransportRecords();
        await loadTransportSummary();

        transportMessage("Student transport registration completed.");
    } catch (error) {
        transportMessage(error.message, "error");
    }
});


// ==========================================
// STUDENT TRANSPORT RECORDS
// ==========================================

async function loadStudentTransportRecords() {
    studentTransportRecords = getList(
        await transportRequest(`${TRANSPORT_API}/registrations`)
    );

    updateTransportSessionFilter();
    renderStudentTransportRecords();
}


function updateTransportSessionFilter() {
    const select = transport$("transportSessionFilter");
    const current = select.value;

    const sessions = [
        ...new Set(
            studentTransportRecords
                .map(record => record.academic_session)
                .filter(Boolean)
        )
    ];

    select.innerHTML =
        '<option value="">All Academic Sessions</option>';

    sessions.forEach(session => {
        select.insertAdjacentHTML("beforeend", `
            <option value="${escapeTransportHTML(session)}">
                ${escapeTransportHTML(session)}
            </option>
        `);
    });

    select.value = current;
}


function renderStudentTransportRecords() {
    const tbody = transport$("studentTransportTable");

    const search = transport$("transportSearch").value.toLowerCase().trim();
    const session = transport$("transportSessionFilter").value;
    const status = transport$("transportStatusFilter").value;

    const filtered = studentTransportRecords.filter(record => {
        const text = [
            record.student_name,
            record.registration_number,
            record.route_name,
            record.vehicle_number
        ].join(" ").toLowerCase();

        return (
            (!search || text.includes(search)) &&
            (!session || record.academic_session === session) &&
            (!status || record.status === status)
        );
    });

    if (!filtered.length) {
        tbody.innerHTML =
            '<tr><td colspan="8">No matching transport records found.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(record => `
        <tr>
            <td>${escapeTransportHTML(record.student_name || "-")}</td>
            <td>${escapeTransportHTML(record.registration_number || "-")}</td>
            <td>${escapeTransportHTML(record.route_name || "-")}</td>
            <td>${escapeTransportHTML(record.vehicle_number || "Not assigned")}</td>
            <td>₦${money(record.transport_fee)}</td>
            <td>${escapeTransportHTML(record.academic_session)}</td>
            <td>${escapeTransportHTML(record.status)}</td>
            <td>
                ${record.status === "active" ? `
                    <button class="action-button danger-button"
                        onclick="cancelStudentTransport(${record.id})">
                        Cancel
                    </button>
                ` : "-"}
            </td>
        </tr>
    `).join("");
}


async function cancelStudentTransport(id) {
    if (!confirm("Cancel this student's transport registration?")) return;

    try {
        await transportRequest(
            `${TRANSPORT_API}/registrations/${id}`,
            { method: "DELETE" }
        );

        await loadStudentTransportRecords();
        await loadTransportSummary();

        transportMessage("Transport registration cancelled.");
    } catch (error) {
        transportMessage(error.message, "error");
    }
}


// ==========================================
// FILTER EVENTS
// ==========================================

transport$("transportSearch").addEventListener(
    "input",
    renderStudentTransportRecords
);

transport$("transportSessionFilter").addEventListener(
    "change",
    renderStudentTransportRecords
);

transport$("transportStatusFilter").addEventListener(
    "change",
    renderStudentTransportRecords
);


// ==========================================
// INITIAL LOAD
// ==========================================

async function initializeTransportManagement() {
    if (!TRANSPORT_TOKEN) {
        transportMessage(
            "Admin session not found. Please log in again.",
            "error"
        );
        return;
    }

    try {
        await Promise.all([
            loadTransportSummary(),
            loadVehicles(),
            loadTransportRoutes(),
            loadTransportStudents(),
            loadStudentTransportRecords()
        ]);
    } catch (error) {
        transportMessage(error.message, "error");
    }
}


document.addEventListener(
    "DOMContentLoaded",
    initializeTransportManagement
);
