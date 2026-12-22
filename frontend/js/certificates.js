"use strict";

// ==========================================
// AUMCHST CERTIFICATE MANAGEMENT
// ==========================================

const CERTIFICATE_API = "/certificates";
const CERTIFICATE_TOKEN = sessionStorage.getItem("aum_admin_token");

let certificateRecords = [];

function certificateHeaders() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${CERTIFICATE_TOKEN}`
    };
}

async function certificateRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...certificateHeaders(),
            ...(options.headers || {})
        }
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.detail || "Certificate request failed."
        );
    }

    return result;
}

function certEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function certDate(value) {
    if (!value) return "---";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "---"
        : date.toLocaleDateString();
}

function certificateMessage(message, success = true) {
    const element = document.getElementById("certificate-message");

    element.textContent = message;
    element.style.color = success ? "#087443" : "#b42318";
}

// ==========================================
// LOAD STUDENTS
// ==========================================

async function loadCertificateStudents() {
    const select = document.getElementById("certificate-student");

    try {
        const students = await certificateRequest(
            "/student-management/"
        );

        select.innerHTML = `
            <option value="">Select Student</option>
        `;

        students.forEach(student => {
            const option = document.createElement("option");

            option.value = student.id;
            option.textContent =
                `${student.full_name} (${student.registration_number})`;

            select.appendChild(option);
        });

    } catch (error) {
        console.error("Student loading error:", error);

        select.innerHTML = `
            <option value="">Unable to load students</option>
        `;
    }
}

// ==========================================
// CREATE CERTIFICATE
// ==========================================

document.getElementById("certificate-form").addEventListener(
    "submit",
    async function(event) {
        event.preventDefault();

        const form = new FormData(this);

        const data = {
            student_id: Number(form.get("student_id")),
            qualification: form.get("qualification").trim(),
            course_name: form.get("course_name").trim(),
            graduation_year: form.get("graduation_year").trim(),
            issue_date: form.get("issue_date")
        };

        try {
            const result = await certificateRequest(
                `${CERTIFICATE_API}/`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );

            certificateMessage(
                `${result.message} Certificate Number: ${result.certificate.certificate_number}`
            );

            this.reset();

            await loadCertificates();

        } catch (error) {
            certificateMessage(error.message, false);
        }
    }
);

// ==========================================
// LOAD CERTIFICATES
// ==========================================

async function loadCertificates() {
    const table = document.getElementById("certificates-table");

    try {
        certificateRecords = await certificateRequest(
            `${CERTIFICATE_API}/`
        );

        displayCertificates(certificateRecords);

    } catch (error) {
        table.innerHTML = `
            <tr>
                <td colspan="9">${certEscape(error.message)}</td>
            </tr>
        `;
    }
}

// ==========================================
// DISPLAY CERTIFICATES
// ==========================================

function displayCertificates(records) {
    const table = document.getElementById("certificates-table");

    if (!records.length) {
        table.innerHTML = `
            <tr>
                <td colspan="9">No certificate records found.</td>
            </tr>
        `;
        return;
    }

    table.innerHTML = records.map(certificate => `
        <tr>
            <td>${certEscape(certificate.student_name)}</td>

            <td>${certEscape(certificate.registration_number)}</td>

            <td>${certEscape(certificate.certificate_number)}</td>

            <td>${certEscape(certificate.qualification)}</td>

            <td>${certEscape(certificate.course_name)}</td>

            <td>${certEscape(certificate.graduation_year)}</td>

            <td>${certDate(certificate.issue_date)}</td>

            <td>${certEscape(certificate.certificate_status)}</td>

            <td>
                <div class="cert-actions">

                    ${
                        certificate.certificate_status !== "issued"
                        ? `<button class="cert-btn"
                            onclick="updateCertificateStatus(${certificate.id}, 'issued')">
                            Approve
                           </button>`
                        : ""
                    }

                    ${
                        certificate.certificate_status !== "revoked"
                        ? `<button class="cert-btn danger"
                            onclick="updateCertificateStatus(${certificate.id}, 'revoked')">
                            Revoke
                           </button>`
                        : ""
                    }

                    <button class="cert-btn secondary"
                        onclick="showCertificateVerification('${encodeURIComponent(certificate.verification_code)}')">
                        Verification
                    </button>

                    <button class="cert-btn danger"
                        onclick="deleteCertificate(${certificate.id})">
                        Delete
                    </button>

                </div>
            </td>
        </tr>
    `).join("");
}

// ==========================================
// UPDATE CERTIFICATE STATUS
// ==========================================

async function updateCertificateStatus(certificateId, status) {
    const action = status === "issued" ? "approve" : "revoke";

    if (!confirm(`Are you sure you want to ${action} this certificate?`)) {
        return;
    }

    try {
        const result = await certificateRequest(
            `${CERTIFICATE_API}/${certificateId}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    certificate_status: status
                })
            }
        );

        alert(result.message || "Certificate status updated.");

        await loadCertificates();

    } catch (error) {
        alert(error.message);
    }
}

// ==========================================
// DELETE CERTIFICATE
// ==========================================

async function deleteCertificate(certificateId) {
    if (!confirm("Are you sure you want to delete this certificate record?")) {
        return;
    }

    try {
        const result = await certificateRequest(
            `${CERTIFICATE_API}/${certificateId}`,
            { method: "DELETE" }
        );

        alert(result.message || "Certificate deleted.");

        await loadCertificates();

    } catch (error) {
        alert(error.message);
    }
}

// ==========================================
// SEARCH CERTIFICATES
// ==========================================

document.getElementById("certificate-search").addEventListener(
    "input",
    function() {
        const search = this.value.toLowerCase().trim();

        const filtered = certificateRecords.filter(item => {
            return [
                item.student_name,
                item.registration_number,
                item.certificate_number,
                item.qualification,
                item.course_name,
                item.graduation_year,
                item.certificate_status
            ].some(value =>
                String(value || "").toLowerCase().includes(search)
            );
        });

        displayCertificates(filtered);
    }
);

// ==========================================
// SHOW VERIFICATION CODE
// ==========================================

function showCertificateVerification(encodedCode) {
    const code = decodeURIComponent(encodedCode);

    const input = document.getElementById("verification-code");

    input.value = code;

    document.getElementById("verification-form").scrollIntoView({
        behavior: "smooth"
    });
}

// ==========================================
// VERIFY CERTIFICATE
// ==========================================

document.getElementById("verification-form").addEventListener(
    "submit",
    async function(event) {
        event.preventDefault();

        const code = document.getElementById(
            "verification-code"
        ).value.trim();

        const resultBox = document.getElementById(
            "verification-result"
        );

        resultBox.hidden = false;
        resultBox.textContent = "Verifying certificate...";

        try {
            const response = await fetch(
                `${CERTIFICATE_API}/verify/${encodeURIComponent(code)}`
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.detail || "Verification failed.");
            }

            if (result.valid) {
                resultBox.innerHTML = `
                    <h3 style="color:#087443;">✓ Valid Certificate</h3>

                    <p><strong>Message:</strong>
                    ${certEscape(result.message)}</p>

                    <p><strong>Certificate Number:</strong>
                    ${certEscape(result.certificate_number)}</p>

                    <p><strong>Student:</strong>
                    ${certEscape(result.student_name)}</p>

                    <p><strong>Qualification:</strong>
                    ${certEscape(result.qualification)}</p>

                    <p><strong>Course:</strong>
                    ${certEscape(result.course_name)}</p>

                    <p><strong>Graduation Year:</strong>
                    ${certEscape(result.graduation_year)}</p>

                    <p><strong>Issue Date:</strong>
                    ${certDate(result.issue_date)}</p>
                `;
            } else {
                resultBox.innerHTML = `
                    <h3 style="color:#b42318;">✕ Invalid Certificate</h3>

                    <p>${certEscape(result.message)}</p>

                    ${
                        result.certificate_status
                        ? `<p>Status: ${certEscape(result.certificate_status)}</p>`
                        : ""
                    }
                `;
            }

        } catch (error) {
            resultBox.innerHTML = `
                <p style="color:#b42318;">
                    ${certEscape(error.message)}
                </p>
            `;
        }
    }
);

// ==========================================
// INITIALIZE
// ==========================================

document.addEventListener("DOMContentLoaded", async function() {
    if (!CERTIFICATE_TOKEN) {
        alert("Please login as administrator first.");
        window.location.href = "/admin-panel";
        return;
    }

    await Promise.all([
        loadCertificateStudents(),
        loadCertificates()
    ]);
});
