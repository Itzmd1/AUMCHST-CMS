"use strict";

const REPORT_API = "/reports";

const reportMessage = document.getElementById("report-message");
const reportHead = document.getElementById("report-head");
const reportBody = document.getElementById("report-body");

function reportHeaders() {
    const token = sessionStorage.getItem("aum_admin_token");

    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}

function formatMoney(value) {
    return "₦" + Number(value || 0).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function showMessage(message, error = false) {
    reportMessage.textContent = message;
    reportMessage.style.color = error ? "#c62828" : "#075b40";
}

async function fetchReport(endpoint) {
    const token = sessionStorage.getItem("aum_admin_token");

    if (!token) {
        throw new Error("Admin login session not found. Please log in again.");
    }

    const response = await fetch(endpoint, {
        method: "GET",
        headers: reportHeaders()
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.detail || "Unable to load report.");
    }

    return data;
}

function getSessionQuery() {
    const session = document.getElementById("academic-session").value.trim();

    return session
        ? "?academic_session=" + encodeURIComponent(session)
        : "";
}

function getSemesterQuery() {
    const session = document.getElementById("academic-session").value.trim();
    const semester = document.getElementById("semester").value.trim();

    const params = new URLSearchParams();

    if (session) params.set("academic_session", session);
    if (semester) params.set("semester", semester);

    return params.toString() ? "?" + params.toString() : "";
}

async function loadSummary() {
    try {
        const data = await fetchReport(
            REPORT_API + "/summary" + getSessionQuery()
        );

        document.getElementById("total-students").textContent =
            Number(data.total_active_students || 0).toLocaleString();

        document.getElementById("total-paid").textContent =
            formatMoney(data.verified_payments);

        document.getElementById("total-pending").textContent =
            formatMoney(data.pending_payments);

        document.getElementById("total-attendance").textContent =
            Number(data.attendance_records || 0).toLocaleString();

        document.getElementById("total-examinations").textContent =
            Number(data.examination_records || 0).toLocaleString();

        document.getElementById("average-score").textContent =
            Number(data.average_score || 0).toFixed(2) + "%";

        showMessage("Report summary updated successfully.");

    } catch (error) {
        showMessage(error.message, true);
    }
}

function renderTable(columns, records) {
    reportHead.replaceChildren();
    reportBody.replaceChildren();

    const headerRow = document.createElement("tr");

    columns.forEach(column => {
        const th = document.createElement("th");
        th.textContent = column.label;
        headerRow.appendChild(th);
    });

    reportHead.appendChild(headerRow);

    if (!records || records.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = columns.length;
        cell.textContent = "No records found.";

        row.appendChild(cell);
        reportBody.appendChild(row);
        return;
    }

    records.forEach(record => {
        const row = document.createElement("tr");

        columns.forEach(column => {
            const cell = document.createElement("td");
            let value = record[column.key];

            if (column.money) {
                value = formatMoney(value);
            } else if (typeof value === "boolean") {
                value = value ? "Active" : "Inactive";
            } else if (value === null || value === undefined || value === "") {
                value = "---";
            }

            if (column.date && value !== "---") {
                value = String(value).replace("T", " ").slice(0, 19);
            }

            cell.textContent = String(value);
            row.appendChild(cell);
        });

        reportBody.appendChild(row);
    });
}

async function loadStudentsReport() {
    const data = await fetchReport(REPORT_API + "/students");

    document.getElementById("report-title").textContent =
        "Student Management Report";

    renderTable([
        {key: "id", label: "ID"},
        {key: "registration_number", label: "Registration Number"},
        {key: "full_name", label: "Student Name"},
        {key: "email", label: "Email"},
        {key: "phone", label: "Phone"},
        {key: "gender", label: "Gender"},
        {key: "course", label: "Course"},
        {key: "is_active", label: "Status"}
    ], data.students);
}

async function loadFinanceReport() {
    const data = await fetchReport(
        REPORT_API + "/finance" + getSessionQuery()
    );

    document.getElementById("report-title").textContent =
        "Financial Management Report";

    renderTable([
        {key: "id", label: "ID"},
        {key: "student_id", label: "Student ID"},
        {key: "payment_reference", label: "Payment Reference"},
        {key: "payment_type", label: "Payment Type"},
        {key: "amount", label: "Amount", money: true},
        {key: "payment_method", label: "Payment Method"},
        {key: "academic_session", label: "Session"},
        {key: "semester", label: "Semester"},
        {key: "payment_status", label: "Status"},
        {key: "created_at", label: "Date", date: true}
    ], data.payments);

    showMessage(
        "Fee Structure: " + formatMoney(data.total_fee_structure) +
        " | Verified: " + formatMoney(data.verified_amount) +
        " | Pending: " + formatMoney(data.pending_amount) +
        " | Rejected: " + formatMoney(data.rejected_amount)
    );
}

async function loadAttendanceReport() {
    const data = await fetchReport(
        REPORT_API + "/attendance" + getSemesterQuery()
    );

    document.getElementById("report-title").textContent =
        "Student Attendance Report";

    renderTable([
        {key: "id", label: "ID"},
        {key: "student_id", label: "Student ID"},
        {key: "course_id", label: "Course ID"},
        {key: "academic_session", label: "Session"},
        {key: "semester", label: "Semester"},
        {key: "attendance_date", label: "Date"},
        {key: "status", label: "Attendance Status"},
        {key: "remarks", label: "Remarks"}
    ], data.records);

    showMessage(
        "Total: " + data.total_records +
        " | Present: " + data.present +
        " | Absent: " + data.absent +
        " | Late: " + data.late +
        " | Attendance: " + data.attendance_percentage + "%"
    );
}

async function loadExaminationReport() {
    const data = await fetchReport(
        REPORT_API + "/examinations" + getSemesterQuery()
    );

    document.getElementById("report-title").textContent =
        "Examination & Results Report";

    renderTable([
        {key: "id", label: "ID"},
        {key: "student_id", label: "Student ID"},
        {key: "course_id", label: "Course ID"},
        {key: "academic_session", label: "Session"},
        {key: "semester", label: "Semester"},
        {key: "ca_score", label: "CA Score"},
        {key: "examination_score", label: "Exam Score"},
        {key: "total_score", label: "Total"},
        {key: "grade", label: "Grade"},
        {key: "remark", label: "Remark"}
    ], data.results);

    showMessage(
        "Total Results: " + data.total_results +
        " | Passed: " + data.passed +
        " | Failed: " + data.failed +
        " | Average Score: " + data.average_score
    );
}

const reportLoaders = {
    students: loadStudentsReport,
    finance: loadFinanceReport,
    attendance: loadAttendanceReport,
    examinations: loadExaminationReport
};

document.querySelectorAll("[data-report]").forEach(button => {
    button.addEventListener("click", async () => {
        const reportName = button.dataset.report;
        const loader = reportLoaders[reportName];

        if (!loader) return;

        showMessage("Loading report...");

        document.querySelectorAll("[data-report]").forEach(item => {
            item.disabled = true;
        });

        try {
            await loader();
            showMessage("Report loaded successfully.");
        } catch (error) {
            showMessage(error.message, true);
        } finally {
            document.querySelectorAll("[data-report]").forEach(item => {
                item.disabled = false;
            });
        }
    });
});

document.getElementById("load-summary").addEventListener(
    "click",
    loadSummary
);
