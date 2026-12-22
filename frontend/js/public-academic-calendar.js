const API_URL = "/academic-calendar/public";

const sessionFilter = document.getElementById("session-filter");
const filterButton = document.getElementById("filter-button");
const resetButton = document.getElementById("reset-button");
const message = document.getElementById("calendar-message");
const tableBody = document.getElementById("public-calendar-body");

async function loadEvents() {
    message.textContent = "Loading academic calendar...";
    tableBody.replaceChildren();

    const params = new URLSearchParams();
    const session = sessionFilter.value.trim();

    if (session) {
        params.set("academic_session", session);
    }

    const query = params.toString();
    const url = query ? `${API_URL}?${query}` : API_URL;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Unable to load academic calendar.");
        }

        const events = await response.json();

        if (!Array.isArray(events) || events.length === 0) {
            message.textContent = "No academic events found.";
            return;
        }

        events.forEach((event) => {
            const row = document.createElement("tr");

            const values = [
                event.title,
                event.event_type,
                event.start_date,
                event.end_date,
                event.academic_session,
                event.semester || "---",
                event.status
            ];

            values.forEach((value) => {
                const cell = document.createElement("td");
                cell.textContent = value || "---";
                row.appendChild(cell);
            });

            tableBody.appendChild(row);
        });

        message.textContent = `${events.length} academic event(s) found.`;
    } catch (error) {
        message.textContent = error.message;
    }
}

filterButton.addEventListener("click", loadEvents);

resetButton.addEventListener("click", () => {
    sessionFilter.value = "";
    loadEvents();
});

loadEvents();
