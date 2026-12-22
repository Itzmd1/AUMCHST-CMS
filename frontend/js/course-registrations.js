document.addEventListener("DOMContentLoaded", () => {
    const token = sessionStorage.getItem("aum_admin_token");

    const tableBody = document.getElementById("registrationsTableBody");
    const message = document.getElementById("registrationMessage");

    const totalEl = document.getElementById("totalRegistrations");
    const registeredEl = document.getElementById("registeredCount");
    const droppedEl = document.getElementById("droppedCount");
    const cancelledEl = document.getElementById("cancelledCount");

    const searchInput = document.getElementById("registrationSearch");
    const sessionInput = document.getElementById("academicSession");
    const semesterFilter = document.getElementById("semesterFilter");
    const statusFilter = document.getElementById("statusFilter");

    if (!token) {
        message.textContent = "Admin login required. Please log in again.";
        return;
    }

    const headers = {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };

    async function loadSummary() {
        try {
            const response = await fetch("/student-course-registration/admin/summary", {
                headers
            });

            if (!response.ok) {
                throw new Error("Unable to load registration summary.");
            }

            const data = await response.json();

            totalEl.textContent = data.total ?? 0;
            registeredEl.textContent = data.registered ?? 0;
            droppedEl.textContent = data.dropped ?? 0;
            cancelledEl.textContent = data.cancelled ?? 0;
        } catch (error) {
            message.textContent = error.message;
        }
    }

    async function loadRegistrations() {
        tableBody.innerHTML = `
            <tr><td colspan="9">Loading registrations...</td></tr>
        `;

        const params = new URLSearchParams();

        if (searchInput.value.trim()) {
            params.set("search", searchInput.value.trim());
        }

        if (sessionInput.value.trim()) {
            params.set("academic_session", sessionInput.value.trim());
        }

        if (semesterFilter.value) {
            params.set("semester", semesterFilter.value);
        }

        if (statusFilter.value) {
            params.set("status", statusFilter.value);
        }

        try {
            const response = await fetch(
                `/student-course-registration/admin/registrations?${params.toString()}`,
                { headers }
            );

            if (!response.ok) {
                throw new Error("Unable to load course registrations.");
            }

            const records = await response.json();

            if (!records.length) {
                tableBody.innerHTML = `
                    <tr><td colspan="9">No course registrations found.</td></tr>
                `;
                return;
            }

            tableBody.innerHTML = records.map((record, index) => `
                <tr>
                    <td>${index + 1}</td>
                    <td>${escapeHTML(record.student_name)}</td>
                    <td>${escapeHTML(record.registration_number)}</td>
                    <td>${escapeHTML(record.course_code)}</td>
                    <td>${escapeHTML(record.course_name)}</td>
                    <td>${escapeHTML(record.academic_session)}</td>
                    <td>${escapeHTML(record.semester)}</td>
                    <td>${escapeHTML(record.status)}</td>
                    <td>
                        <select class="registration-status"
                                data-id="${Number(record.registration_id)}">
                            <option value="registered" ${record.status === "registered" ? "selected" : ""}>Registered</option>
                            <option value="dropped" ${record.status === "dropped" ? "selected" : ""}>Dropped</option>
                            <option value="cancelled" ${record.status === "cancelled" ? "selected" : ""}>Cancelled</option>
                        </select>
                        <button type="button"
                                class="update-registration"
                                data-id="${Number(record.registration_id)}">
                            Update
                        </button>
                    </td>
                </tr>
            `).join("");
        } catch (error) {
            tableBody.innerHTML = `
                <tr><td colspan="9">${escapeHTML(error.message)}</td></tr>
            `;
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    async function updateRegistration(registrationId, status) {
        if (!confirm(`Change registration status to "${status}"?`)) {
            return;
        }

        try {
            const response = await fetch(
                `/student-course-registration/admin/registrations/${registrationId}/status`,
                {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({ status })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.detail || "Unable to update registration.");
            }

            message.textContent = "Registration status updated successfully.";

            await loadSummary();
            await loadRegistrations();
        } catch (error) {
            message.textContent = error.message;
        }
    }

    document.getElementById("filterRegistrations")
        .addEventListener("click", loadRegistrations);

    document.getElementById("resetFilters")
        .addEventListener("click", () => {
            searchInput.value = "";
            sessionInput.value = "";
            semesterFilter.value = "";
            statusFilter.value = "";

            loadRegistrations();
        });

    tableBody.addEventListener("click", event => {
        const button = event.target.closest(".update-registration");

        if (!button) return;

        const registrationId = Number(button.dataset.id);
        const select = tableBody.querySelector(
            `.registration-status[data-id="${registrationId}"]`
        );

        if (!select) return;

        updateRegistration(registrationId, select.value);
    });

    loadSummary();
    loadRegistrations();
});
