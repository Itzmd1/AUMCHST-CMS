"use strict";

// ==========================================
// AUMCHST FEE MANAGEMENT SYSTEM
// ==========================================

const API = "/fees";
const COURSE_API = "/courses";

const token = sessionStorage.getItem("aum_admin_token");

let currentStudent = null;


// ==========================================
// HELPER FUNCTIONS
// ==========================================

function headers() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    };
}

function money(amount) {
    return "₦" + Number(amount || 0).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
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

async function apiRequest(url, options = {}) {
    if (!token) {
        throw new Error("Admin session expired. Please login again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            ...headers(),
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
// LOAD COURSES
// ==========================================

async function loadCourses() {
    const select = document.getElementById("fee_course");

    try {
        const response = await fetch("/courses/");

        if (!response.ok) {
            throw new Error("Unable to load courses");
        }

        const courses = await response.json();

        select.innerHTML = `
            <option value="">Select Course</option>
        `;

        courses.forEach(course => {
            if (!course.is_active) return;

            const option = document.createElement("option");
            option.value = course.id;
            option.textContent =
                `${course.course_code} - ${course.course_name}`;

            select.appendChild(option);
        });

    } catch (error) {
        select.innerHTML = `
            <option value="">Unable to load courses</option>
        `;
        console.error(error);
    }
}

// ==========================================
// CREATE SCHOOL FEES
// ==========================================

document.getElementById("feeForm").addEventListener("submit", async event => {
    event.preventDefault();

    const courseId = document.getElementById("fee_course").value;

    if (!courseId) {
        showMessage("feeMessage", "Please select a course.");
        return;
    }

    const payload = {
        fee_name: document.getElementById("fee_name").value.trim(),
        amount: Number(document.getElementById("fee_amount").value),
        academic_session: document.getElementById("fee_session").value.trim(),
        course_id: Number(courseId),
        semester: document.getElementById("fee_semester").value || null
    };

    try {
        await apiRequest(`${API}/admin/create`, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        showMessage(
            "feeMessage",
            "School fees saved successfully.",
            true
        );

        event.target.reset();

    } catch (error) {
        showMessage("feeMessage", error.message);
    }
});


// ==========================================
// SEARCH STUDENT - LIVE SEARCH
// ==========================================

let studentSearchTimer = null;
let studentSearchRequest = 0;

function clearStudentDetails() {
    currentStudent = null;

    document.getElementById("studentId").value = "";
    document.getElementById("studentName").textContent = "-";
    document.getElementById("studentRegNo").textContent = "-";
    document.getElementById("studentCourse").textContent = "-";
    document.getElementById("studentPhone").textContent = "-";
    document.getElementById("studentEmail").textContent = "-";
    document.getElementById("studentDetails").style.display = "none";

    document.getElementById("totalFees").textContent = money(0);
    document.getElementById("totalPaid").textContent = money(0);
    document.getElementById("feeBalance").textContent = money(0);

    showMessage("summaryMessage", "");
}

async function searchStudent() {
    const registrationNumber = document
        .getElementById("registrationNumber")
        .value.trim();

    const requestId = ++studentSearchRequest;

    if (!registrationNumber) {
        clearStudentDetails();
        showMessage("searchMessage", "");
        return;
    }

    if (registrationNumber.length < 3) {
        clearStudentDetails();
        showMessage("searchMessage", "Continue entering the registration number.");
        return;
    }

    clearStudentDetails();
    showMessage("searchMessage", "Searching student...", true);

    try {
        const student = await apiRequest(
            `${API}/admin/student/search/${encodeURIComponent(registrationNumber)}`
        );

        if (requestId !== studentSearchRequest) return;

        currentStudent = student;

        document.getElementById("studentId").value = student.student_id;
        document.getElementById("studentName").textContent = student.full_name || "-";
        document.getElementById("studentRegNo").textContent = student.registration_number || "-";
        document.getElementById("studentCourse").textContent = student.course || "-";
        document.getElementById("studentPhone").textContent = student.phone || "-";
        document.getElementById("studentEmail").textContent = student.email || "-";
        document.getElementById("studentDetails").style.display = "block";

        showMessage("searchMessage", "Student found successfully.", true);

    } catch (error) {
        if (requestId !== studentSearchRequest) return;

        clearStudentDetails();
        showMessage("searchMessage", error.message);
    }
}

document.getElementById("registrationNumber").addEventListener("input", () => {
    clearTimeout(studentSearchTimer);

    studentSearchRequest++;
    clearStudentDetails();

    const registrationNumber = document
        .getElementById("registrationNumber")
        .value.trim();

    if (!registrationNumber) {
        showMessage("searchMessage", "");
        return;
    }

    if (registrationNumber.length < 3) {
        showMessage("searchMessage", "Continue entering the registration number.");
        return;
    }

    showMessage("searchMessage", "Waiting for input...", true);

    studentSearchTimer = setTimeout(searchStudent, 500);
});

document.getElementById("searchStudentBtn").addEventListener("click", () => {
    clearTimeout(studentSearchTimer);
    searchStudent();
});

// CHECK STUDENT FEES AND BALANCE
// ==========================================

document.getElementById("loadSummaryBtn").addEventListener("click", async () => {

    if (!currentStudent) {
        showMessage("summaryMessage", "Search for a student first.");
        return;
    }

    const session = document.getElementById("summarySession").value.trim();

    if (!session) {
        showMessage("summaryMessage", "Enter academic session.");
        return;
    }

    try {
        const summary = await apiRequest(
            `${API}/admin/student/${currentStudent.student_id}/summary?academic_session=${encodeURIComponent(session)}`
        );

        document.getElementById("totalFees").textContent =
            money(summary.total_fees);

        document.getElementById("totalPaid").textContent =
            money(summary.total_paid);

        document.getElementById("feeBalance").textContent =
            money(summary.balance);

        showMessage(
            "summaryMessage",
            "Student fee summary loaded.",
            true
        );

    } catch (error) {
        showMessage("summaryMessage", error.message);
    }
});


// ==========================================
// RECORD PAYMENT
// ==========================================

document.getElementById("paymentForm").addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentStudent) {
        showMessage("paymentMessage", "Search for a student first.");
        return;
    }

    const payload = {
        student_id: Number(currentStudent.student_id),
        payment_type: document.getElementById("payment_type").value,
        amount: Number(document.getElementById("payment_amount").value),
        payment_method: document.getElementById("payment_method").value,
        academic_session: document.getElementById("payment_session").value.trim(),
        semester: document.getElementById("payment_semester").value || null,
        transaction_id: document.getElementById("transaction_id").value.trim() || null
    };

    try {
        const result = await apiRequest(`${API}/admin/payment/record`, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        showMessage(
            "paymentMessage",
            `Payment recorded. Reference: ${result.payment.payment_reference}. Awaiting verification.`,
            true
        );

        event.target.reset();

        await loadPaymentHistory();

    } catch (error) {
        showMessage("paymentMessage", error.message);
    }
});


// ==========================================
// LOAD PAYMENT HISTORY
// ==========================================

async function loadPaymentHistory() {

    const tbody = document.getElementById("paymentHistoryBody");

    tbody.innerHTML = `
        <tr><td colspan="9">Loading payment history...</td></tr>
    `;

    try {
        const payments = await apiRequest(
            `${API}/admin/payments/all`
        );

        if (!payments.length) {
            tbody.innerHTML = `
                <tr><td colspan="9">No payment records found.</td></tr>
            `;
            return;
        }

        tbody.innerHTML = payments.map(payment => {

            const status = String(payment.payment_status || "").toLowerCase();

            let action = "";

            if (status === "pending") {
                action = `
                    <button class="fees-btn verify-payment"
                        data-id="${Number(payment.id)}">
                        Verify
                    </button>
                `;
            } else if (status === "verified") {
                action = `
                    <button class="fees-btn gold-btn print-receipt"
                        data-reference="${escapeHTML(payment.payment_reference)}">
                        Receipt
                    </button>
                `;
            } else {
                action = "-";
            }

            return `
                <tr>
                    <td>${escapeHTML(payment.student_name)}</td>
                    <td>${escapeHTML(payment.registration_number)}</td>
                    <td>${escapeHTML(payment.payment_reference)}</td>
                    <td>${escapeHTML(payment.payment_type)}</td>
                    <td>${money(payment.amount)}</td>
                    <td>${escapeHTML(payment.payment_method)}</td>
                    <td class="status-${escapeHTML(status)}">
                        ${escapeHTML(payment.payment_status)}
                    </td>
                    <td>${escapeHTML(payment.created_at)}</td>
                    <td>${action}</td>
                </tr>
            `;

        }).join("");

    } catch (error) {
        tbody.innerHTML = `
            <tr><td colspan="9">${escapeHTML(error.message)}</td></tr>
        `;
    }
}


// ==========================================
// VERIFY PAYMENT
// ==========================================

document.getElementById("paymentHistoryBody").addEventListener("click", async event => {

    const button = event.target.closest(".verify-payment");

    if (!button) return;

    const paymentId = button.dataset.id;

    if (!confirm("Are you sure you want to verify this payment?")) {
        return;
    }

    try {
        await apiRequest(
            `${API}/admin/payment/${paymentId}/verify`,
            { method: "PUT" }
        );

        showMessage(
            "historyMessage",
            "Payment verified successfully.",
            true
        );

        await loadPaymentHistory();

        if (currentStudent) {
            document.getElementById("loadSummaryBtn").click();
        }

    } catch (error) {
        showMessage("historyMessage", error.message);
    }
});


// ==========================================
// PRINT PAYMENT RECEIPT
// ==========================================

document.getElementById("paymentHistoryBody").addEventListener("click", async event => {

    const button = event.target.closest(".print-receipt");

    if (!button) return;

    const reference = button.dataset.reference;

    try {
        const receipt = await apiRequest(
            `${API}/admin/payment/receipt/${encodeURIComponent(reference)}`
        );

        const printWindow = window.open("", "_blank");

        if (!printWindow) {
            throw new Error("Allow pop-ups to print the receipt.");
        }

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Payment Receipt</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        padding: 30px;
                        color: #222;
                    }

                    .receipt {
                        max-width: 650px;
                        margin: auto;
                        border: 2px solid #075c40;
                        padding: 25px;
                    }

                    h1, h2, p {
                        text-align: center;
                    }

                    h1 {
                        color: #075c40;
                        font-size: 22px;
                    }

                    .motto {
                        color: #a17c16;
                    }

                    .receipt-title {
                        border-top: 2px solid #d4af37;
                        border-bottom: 2px solid #d4af37;
                        padding: 12px;
                        margin: 20px 0;
                    }

                    .row {
                        display: flex;
                        justify-content: space-between;
                        gap: 15px;
                        border-bottom: 1px solid #ddd;
                        padding: 10px 0;
                    }

                    .amount {
                        font-size: 22px;
                        font-weight: bold;
                        color: #075c40;
                    }

                    .footer {
                        margin-top: 30px;
                    }

                    @media print {
                        button {
                            display: none;
                        }
                    }
                </style>
            </head>

            <body>
                <div class="receipt">

                    <h1>${escapeHTML(receipt.college)}</h1>

                    <p class="motto">
                        ${escapeHTML(receipt.motto)}
                    </p>

                    <h2 class="receipt-title">
                        ${escapeHTML(receipt.receipt_title)}
                    </h2>

                    <div class="row">
                        <strong>Student Name:</strong>
                        <span>${escapeHTML(receipt.student_name)}</span>
                    </div>

                    <div class="row">
                        <strong>Registration Number:</strong>
                        <span>${escapeHTML(receipt.registration_number)}</span>
                    </div>

                    <div class="row">
                        <strong>Course:</strong>
                        <span>${escapeHTML(receipt.course)}</span>
                    </div>

                    <div class="row">
                        <strong>Payment Reference:</strong>
                        <span>${escapeHTML(receipt.payment_reference)}</span>
                    </div>

                    <div class="row">
                        <strong>Payment Type:</strong>
                        <span>${escapeHTML(receipt.payment_type)}</span>
                    </div>

                    <div class="row">
                        <strong>Payment Method:</strong>
                        <span>${escapeHTML(receipt.payment_method)}</span>
                    </div>

                    <div class="row">
                        <strong>Academic Session:</strong>
                        <span>${escapeHTML(receipt.academic_session)}</span>
                    </div>

                    <div class="row">
                        <strong>Semester:</strong>
                        <span>${escapeHTML(receipt.semester || "N/A")}</span>
                    </div>

                    <div class="row">
                        <strong>Payment Date:</strong>
                        <span>${escapeHTML(receipt.payment_date)}</span>
                    </div>

                    <div class="row">
                        <strong>Status:</strong>
                        <span>${escapeHTML(receipt.payment_status)}</span>
                    </div>

                    <div class="row amount">
                        <strong>Amount Paid:</strong>
                        <span>${money(receipt.amount)}</span>
                    </div>

                    <div class="footer">
                        <p>Thank you for your payment.</p>
                        <p>Better Health, Brighter Future.</p>
                        <p>Authorized Signature: __________________</p>
                    </div>

                    <p>
                        <button onclick="window.print()">Print Receipt</button>
                    </p>

                </div>
            </body>
            </html>
        `);

        printWindow.document.close();

    } catch (error) {
        showMessage("historyMessage", error.message);
    }
});


// ==========================================
// REFRESH PAYMENT HISTORY
// ==========================================

document.getElementById("refreshPaymentsBtn").addEventListener(
    "click",
    loadPaymentHistory
);


// ==========================================
// FINANCIAL REPORT
// ==========================================

document.getElementById("loadReportBtn").addEventListener("click", async () => {

    const session = document.getElementById("reportSession").value.trim();

    if (!session) {
        showMessage("reportMessage", "Enter academic session.");
        return;
    }

    try {
        const report = await apiRequest(
            `${API}/admin/reports/summary?academic_session=${encodeURIComponent(session)}`
        );

        document.getElementById("reportExpected").textContent =
            money(report.total_expected);

        document.getElementById("reportCollected").textContent =
            money(report.total_collected);

        document.getElementById("reportPending").textContent =
            money(report.total_pending);

        document.getElementById("verifiedCount").textContent =
            report.verified_transactions;

        document.getElementById("pendingCount").textContent =
            report.pending_transactions;

        showMessage(
            "reportMessage",
            "Financial report loaded successfully.",
            true
        );

    } catch (error) {
        showMessage("reportMessage", error.message);
    }
});


// ==========================================
// INITIALIZE PAGE
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    loadCourses();
    loadPaymentHistory();
});
