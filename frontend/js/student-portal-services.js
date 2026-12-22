const STUDENT_SERVICES_API = {
    results: "/results/student/",
    attendance: "/attendance/student/",
    idCard: "/id-cards/student/",
    announcements: "/cms/public?page=news"
};

function getStudentServiceToken() {
    return sessionStorage.getItem("aum_student_token");
}

function getStudentServiceId() {
    return sessionStorage.getItem("aum_student_id");
}

function setServiceMessage(elementId, message) {
    const element = document.getElementById(elementId);

    if (element) {
        element.textContent = message;
    }
}

function createServiceCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value ?? "---";
    return cell;
}

function createServiceRow(values) {
    const row = document.createElement("tr");

    values.forEach(value => {
        row.appendChild(createServiceCell(value));
    });

    return row;
}

function formatServiceDate(value) {
    if (!value) {
        return "---";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString();
}

async function fetchStudentService(url) {
    const token = getStudentServiceToken();

    if (!token) {
        throw new Error("Please log in to access this service.");
    }

    const response = await fetch(url, {
        method: "GET",
        headers: {
            "Authorization": "Bearer " + token
        }
    });

    if (response.status === 401) {
        throw new Error("Your session has expired. Please log in again.");
    }

    if (!response.ok) {
        let message = "Unable to load this service.";

        try {
            const data = await response.json();
            message = data.detail || message;
        } catch (error) {
            message = "Unable to load this service.";
        }

        throw new Error(message);
    }

    return response.json();
}

function showStudentService(panelId) {
    const panel = document.getElementById(panelId);

    if (panel) {
        panel.hidden = false;
        panel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
}

async function loadStudentResults() {
    showStudentService("student-results-panel");

    const body = document.getElementById("student-results-body");
    body.replaceChildren();

    setServiceMessage("student-results-message", "Loading examination results...");

    try {
        const studentId = getStudentServiceId();

        if (!studentId) {
            throw new Error("Student profile is not available. Please log in again.");
        }

        const results = await fetchStudentService(
            STUDENT_SERVICES_API.results + encodeURIComponent(studentId)
        );

        if (!Array.isArray(results) || results.length === 0) {
            setServiceMessage(
                "student-results-message",
                "No examination results are available yet."
            );
            body.appendChild(createServiceRow([
                "No results available",
                "---",
                "---",
                "---",
                "---",
                "---",
                "---",
                "---"
            ]));
            return;
        }

        results.forEach(result => {
            body.appendChild(createServiceRow([
                result.academic_session,
                result.semester,
                result.course_id,
                result.ca_score,
                result.examination_score,
                result.total_score,
                result.grade,
                result.remark
            ]));
        });

        setServiceMessage(
            "student-results-message",
            "Your examination results have been loaded."
        );
    } catch (error) {
        setServiceMessage("student-results-message", error.message);
    }
}

async function loadStudentAttendance() {
    showStudentService("student-attendance-panel");

    const body = document.getElementById("student-attendance-body");
    body.replaceChildren();

    setServiceMessage("student-attendance-message", "Loading attendance records...");

    try {
        const studentId = getStudentServiceId();

        if (!studentId) {
            throw new Error("Student profile is not available. Please log in again.");
        }

        const records = await fetchStudentService(
            STUDENT_SERVICES_API.attendance + encodeURIComponent(studentId)
        );

        if (!Array.isArray(records) || records.length === 0) {
            setServiceMessage(
                "student-attendance-message",
                "No attendance records are available yet."
            );
            body.appendChild(createServiceRow([
                "No attendance records",
                "---",
                "---",
                "---",
                "---",
                "---"
            ]));
            return;
        }

        records.forEach(record => {
            body.appendChild(createServiceRow([
                formatServiceDate(record.attendance_date),
                record.academic_session,
                record.semester,
                record.course_id,
                record.status,
                record.remarks
            ]));
        });

        setServiceMessage(
            "student-attendance-message",
            "Your attendance records have been loaded."
        );
    } catch (error) {
        setServiceMessage("student-attendance-message", error.message);
    }
}

async function loadStudentIDCard() {
    showStudentService("student-id-card-panel");

    const container = document.getElementById("student-id-card-content");
    container.replaceChildren();

    const loading = document.createElement("p");
    loading.textContent = "Loading student ID card...";
    container.appendChild(loading);

    try {
        const studentId = getStudentServiceId();

        if (!studentId) {
            throw new Error("Student profile is not available. Please log in again.");
        }

        const card = await fetchStudentService(
            STUDENT_SERVICES_API.idCard + encodeURIComponent(studentId)
        );

        container.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = "AUMCHST Student Identification Card";
        container.appendChild(heading);

        const fields = [
            ["Card Number", card.card_number],
            ["Status", card.status],
            ["Issue Date", formatServiceDate(card.issue_date)],
            ["Expiry Date", formatServiceDate(card.expiry_date)]
        ];

        fields.forEach(([label, value]) => {
            const paragraph = document.createElement("p");
            const strong = document.createElement("strong");

            strong.textContent = label + ": ";
            paragraph.appendChild(strong);
            paragraph.appendChild(
                document.createTextNode(value ?? "---")
            );

            container.appendChild(paragraph);
        });

        if (card.passport_url) {
            const image = document.createElement("img");
            image.src = card.passport_url;
            image.alt = "Student passport photograph";
            image.style.maxWidth = "120px";
            image.style.borderRadius = "8px";
            image.style.marginTop = "12px";
            container.appendChild(image);
        }
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.textContent = error.message === "ID card not found"
            ? "No student ID card has been issued yet."
            : error.message;

        container.appendChild(message);
    }
}

async function loadStudentAnnouncements() {
    showStudentService("student-announcements-panel");

    const container = document.getElementById("student-announcements-content");
    container.replaceChildren();

    const loading = document.createElement("p");
    loading.textContent = "Loading college announcements...";
    container.appendChild(loading);

    try {
        const response = await fetch(STUDENT_SERVICES_API.announcements);

        if (!response.ok) {
            throw new Error("Unable to load college announcements.");
        }

        const announcements = await response.json();
        container.replaceChildren();

        if (!Array.isArray(announcements) || announcements.length === 0) {
            const empty = document.createElement("p");
            empty.textContent = "There are no published announcements at this time.";
            container.appendChild(empty);
            return;
        }

        announcements.forEach(item => {
            const card = document.createElement("article");
            card.className = "card";

            const title = document.createElement("h3");
            title.textContent = item.title || "College Announcement";

            const content = document.createElement("p");
            content.textContent = item.content || "";

            const date = document.createElement("small");
            date.textContent = "Published: " + formatServiceDate(item.created_at);

            card.appendChild(title);
            card.appendChild(content);
            card.appendChild(date);

            container.appendChild(card);
        });
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.textContent = error.message;
        container.appendChild(message);
    }
}

document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("load-student-results")
        ?.addEventListener("click", loadStudentResults);

    document.getElementById("load-student-attendance")
        ?.addEventListener("click", loadStudentAttendance);

    document.getElementById("load-student-id-card")
        ?.addEventListener("click", loadStudentIDCard);

    document.getElementById("load-student-announcements")
        ?.addEventListener("click", loadStudentAnnouncements);
});
