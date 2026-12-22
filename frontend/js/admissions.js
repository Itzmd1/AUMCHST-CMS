const API = "/admissions";
const token = sessionStorage.getItem("aum_admin_token");

const table = document.getElementById("admissions-table");
const message = document.getElementById("admission-message");
const search = document.getElementById("search-applications");

let applications = [];

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "green" : "red";
}

// LOAD APPLICATIONS
async function loadApplications() {
    if (!token) {
        showMessage("Please login as administrator.");
        return;
    }

    try {
        const response = await fetch(API + "/", {
            headers: {
                "Authorization": "Bearer " + token
            }
        });

        if (!response.ok) {
            throw new Error("Unable to load applications.");
        }

        applications = await response.json();

        updateAdmissionStats(applications);
        renderApplications(applications);
        showMessage("Applications loaded successfully.", true);

    } catch (error) {
        showMessage(error.message);
    }
}

// RENDER APPLICATION TABLE
function renderApplications(data) {
    table.innerHTML = "";

    if (!data.length) {
        table.innerHTML =
            '<tr><td colspan="6">No applications found.</td></tr>';
        return;
    }

    data.forEach(app => {
        const row = document.createElement("tr");

        [
            app.admission_number
                ? `${app.application_number}\nAdmission: ${app.admission_number}`
                : app.application_number,
            app.full_name,
            app.course,
            app.phone,
            app.status
        ].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value || "-";
            row.appendChild(cell);
        });

        const actions = document.createElement("td");

        const view = document.createElement("button");
        view.textContent = "View Details";
        view.onclick = () => viewApplication(app);
        actions.appendChild(view);

        if (["Approved", "Enrolled"].includes(app.status)) {
            const letter = document.createElement("button");
            letter.textContent = "View Admission Letter";
            letter.onclick = () =>
                openAdmissionLetter(app.application_number);
            actions.appendChild(letter);
        }

        if (app.status === "Pending") {
            const approve = document.createElement("button");
            approve.textContent = "Approve";
            approve.onclick = () =>
                updateStatus(app.application_number, "Approved");

            const reject = document.createElement("button");
            reject.textContent = "Reject";
            reject.onclick = () =>
                updateStatus(app.application_number, "Rejected");

            actions.append(approve, reject);

        } else if (app.status === "Approved") {
            const enroll = document.createElement("button");
            enroll.textContent = "Enroll";
            enroll.onclick = () =>
                enrollApplicant(app.application_number);

            actions.appendChild(enroll);
        }

        row.appendChild(actions);
        table.appendChild(row);
    });
}

// ADD DETAIL TO MODAL
function addDetail(container, label, value) {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return;
    }

    const paragraph = document.createElement("p");
    const strong = document.createElement("strong");

    strong.textContent = label + ": ";

    paragraph.appendChild(strong);
    paragraph.appendChild(
        document.createTextNode(String(value))
    );

    container.appendChild(paragraph);
}

// SECTION HEADING
function addHeading(container, title) {
    const heading = document.createElement("h3");
    heading.textContent = title;
    heading.style.color = "#075b3c";
    heading.style.marginTop = "22px";

    container.appendChild(heading);
}

// VIEW APPLICANT DETAILS
function viewApplication(app) {
    const modal = document.getElementById("application-modal");
    const details = document.getElementById("application-details");
    const passport = document.getElementById("applicant-passport");

    details.innerHTML = "";

    // PERSONAL INFORMATION
    addHeading(details, "Personal Information");

    const personalFields = [
        ["Application Number", app.application_number],
        ["Full Name", app.full_name],
        ["Date of Birth", app.date_of_birth],
        ["Gender", app.gender],
        ["Email", app.email],
        ["Phone", app.phone],
        ["Address", app.address],
        ["Course", app.course],
        ["Application Status", app.status],
        ["Admission Number", app.admission_number],
        ["Date Applied", app.created_at]
    ];

    personalFields.forEach(([label, value]) =>
        addDetail(details, label, value)
    );

    // JSS / REMEDIAL QUALIFICATION
    if (app.jss_school || app.jss_completion_year) {
        addHeading(details, "Remedial Studies Qualification");

        addDetail(details, "JSS School", app.jss_school);
        addDetail(
            details,
            "JSS Completion Year",
            app.jss_completion_year
        );
    }

    // SSCE QUALIFICATION
    if (
        app.exam_type ||
        app.exam_number ||
        app.exam_year ||
        app.ssce_results
    ) {
        addHeading(details, "SSCE Qualification");

        addDetail(details, "Examination Type", app.exam_type);
        addDetail(details, "Examination Number", app.exam_number);
        addDetail(details, "Examination Year", app.exam_year);
        addDetail(details, "Total Credit Passes", app.credit_count);

        if (app.ssce_results) {
            const resultsHeading = document.createElement("h4");
            resultsHeading.textContent = "Subject Results";
            details.appendChild(resultsHeading);

            try {
                const results = JSON.parse(app.ssce_results);

                const resultsTable = document.createElement("table");
                resultsTable.style.width = "100%";
                resultsTable.style.borderCollapse = "collapse";
                resultsTable.style.marginBottom = "15px";

                const header = document.createElement("tr");

                ["Subject", "Grade"].forEach(title => {
                    const th = document.createElement("th");
                    th.textContent = title;
                    th.style.background = "#075b3c";
                    th.style.color = "white";
                    th.style.padding = "9px";
                    th.style.border = "1px solid #ddd";
                    header.appendChild(th);
                });

                resultsTable.appendChild(header);

                Object.entries(results).forEach(([subject, grade]) => {
                    const row = document.createElement("tr");

                    [subject, grade].forEach(value => {
                        const cell = document.createElement("td");
                        cell.textContent = value;
                        cell.style.padding = "9px";
                        cell.style.border = "1px solid #ddd";
                        row.appendChild(cell);
                    });

                    resultsTable.appendChild(row);
                });

                details.appendChild(resultsTable);

            } catch (error) {
                addDetail(
                    details,
                    "Results",
                    "Unable to read stored examination results."
                );
            }
        }
    }

    // BHO QUALIFICATION AND ND2 PATHWAY
    if (app.bho_completed || app.requested_entry_level) {
        addHeading(details, "BHO / Diploma Entry Information");

        addDetail(
            details,
            "Completed Basic Health Orientation",
            app.bho_completed
        );

        addDetail(
            details,
            "Requested Entry Level",
            app.requested_entry_level
        );

        if (
            String(app.bho_completed).toLowerCase() === "yes" &&
            String(app.requested_entry_level).toUpperCase() === "ND 2"
        ) {
            const warning = document.createElement("div");

            warning.textContent =
                "IMPORTANT: This applicant is requesting ND 2 through the BHO pathway. Verify the BHO completion certificate and obtain college approval before admission.";

            warning.style.background = "#fff3cd";
            warning.style.color = "#856404";
            warning.style.border = "1px solid #ffe08a";
            warning.style.padding = "14px";
            warning.style.borderRadius = "7px";
            warning.style.margin = "15px 0";
            warning.style.fontWeight = "bold";

            details.appendChild(warning);
        }
    }

    // PASSPORT
    if (app.photo_url) {
        passport.src = app.photo_url;
        passport.style.display = "inline-block";
    } else {
        passport.removeAttribute("src");
        passport.style.display = "none";
    }

    modal.style.display = "block";
}

// CLOSE MODAL
document.getElementById("close-application-modal")
    .addEventListener("click", () => {
        document.getElementById("application-modal").style.display = "none";
    });

document.getElementById("application-modal")
    .addEventListener("click", event => {
        if (event.target.id === "application-modal") {
            event.target.style.display = "none";
        }
    });


// VIEW AND PRINT ADMISSION LETTER
function escapeLetterHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

async function openAdmissionLetter(number) {
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        showMessage("Please allow pop-ups to view the admission letter.");
        return;
    }

    printWindow.document.write(
        "<p style='font-family:Arial;padding:30px'>Loading admission letter...</p>"
    );

    try {
        const response = await fetch(
            `${API}/public/${encodeURIComponent(number)}/letter`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to load admission letter.");
        }

        const registrationNumber =
            data.registration_number || data.admission_number || "";

        const registrationDetails = registrationNumber
            ? `<p class="number">Registration Number: ${escapeLetterHTML(registrationNumber)}</p>`
            : `<p><strong>Registration:</strong> Your official student registration number will be assigned upon enrollment.</p>`;

        const photo = data.photo_url
            ? `<img src="${escapeLetterHTML(data.photo_url)}"
                    alt="Applicant photograph"
                    style="width:110px;height:125px;object-fit:cover;float:right;">`
            : "";

        printWindow.document.open();
        printWindow.document.write(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Admission Letter - ${escapeLetterHTML(registrationNumber || data.application_number)}</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        color: #222;
                        line-height: 1.7;
                        max-width: 850px;
                        margin: 30px auto;
                        padding: 35px;
                    }
                    header {
                        text-align: center;
                        border-bottom: 3px solid #075b3c;
                        padding-bottom: 15px;
                        color: #075b3c;
                    }
                    h1 { font-size: 23px; margin-bottom: 5px; }
                    h2 { text-align: center; margin: 30px 0; }
                    .details { margin-top: 25px; }
                    .number { font-weight: bold; color: #075b3c; }
                    .signature { margin-top: 55px; }
                    .print-button {
                        background: #075b3c;
                        color: white;
                        padding: 12px 24px;
                        border: none;
                        border-radius: 5px;
                        cursor: pointer;
                    }
                    @media print {
                        body { margin: 0; padding: 20px; }
                        .print-button { display: none; }
                    }
                </style>
            </head>
            <body>
                <header>
                    <h1>${escapeLetterHTML(data.college_name)}</h1>
                    <p>${escapeLetterHTML(data.address)}</p>
                    <p>${escapeLetterHTML(data.email)}</p>
                    <p><strong>${escapeLetterHTML(data.motto)}</strong></p>
                    <p>${escapeLetterHTML(data.tagline)}</p>
                </header>

                <h2>${escapeLetterHTML(data.letter_title)}</h2>

                ${photo}

                <div class="details">
                    <p><strong>Date:</strong> ${escapeLetterHTML(data.date_issued)}</p>
                    ${registrationDetails}
                    <p><strong>Application Number:</strong> ${escapeLetterHTML(data.application_number)}</p>
                </div>

                <p>Dear <strong>${escapeLetterHTML(data.full_name)}</strong>,</p>

                <p>${escapeLetterHTML(data.message)}</p>

                <p>
                    You have been offered provisional admission into
                    <strong>${escapeLetterHTML(data.course)}</strong>
                    at AUM College of Health Science and Technology.
                </p>

                <p>
                    Please keep this letter safely and contact the college
                    for registration and further instructions.
                </p>

                <div class="signature">
                    <p>Yours faithfully,</p>
                    <br>
                    <p>____________________________</p>
                    <p><strong>Admissions Officer</strong></p>
                    <p>AUM College of Health Science and Technology</p>
                </div>

                <button class="print-button" onclick="window.print()">
                    Print / Save as PDF
                </button>
            </body>
            </html>
        `);
        printWindow.document.close();

    } catch (error) {
        printWindow.close();
        showMessage(error.message);
    }
}

// APPROVE OR REJECT APPLICATION
async function updateStatus(number, status) {
    if (!confirm("Are you sure you want to " + status + " this application?")) {
        return;
    }

    try {
        const response = await fetch(
            `${API}/${encodeURIComponent(number)}/status`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + token
                },
                body: JSON.stringify({ status })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Update failed");
        }

        showMessage(result.message, true);
        await loadApplications();

    } catch (error) {
        showMessage(error.message);
    }
}

// OPEN STUDENT ENROLLMENT MODAL
let selectedApplicationNumber = null;

async function enrollApplicant(number) {
    if (!token) {
        showMessage("Please login as administrator.");
        return;
    }

    selectedApplicationNumber = number;

    const modal = document.getElementById("enrollment-modal");
    const departmentSelect = document.getElementById("enrollment-department");
    const programmeSelect = document.getElementById("enrollment-programme");
    const levelSelect = document.getElementById("enrollment-level");
    const yearInput = document.getElementById("enrollment-year");
    const enrollmentMessage = document.getElementById("enrollment-message");

    enrollmentMessage.textContent = "Loading academic options...";
    enrollmentMessage.style.color = "#075b3c";

    departmentSelect.replaceChildren(
        new Option("Select Department", "")
    );
    programmeSelect.replaceChildren(
        new Option("Select Programme", "")
    );
    levelSelect.replaceChildren(
        new Option("Select Level", "")
    );

    programmeSelect.disabled = true;
    levelSelect.disabled = true;
    yearInput.value = new Date().getFullYear();

    modal.style.display = "flex";

    try {
        const headers = {
            "Authorization": "Bearer " + token
        };

        const [departmentResponse, programmeResponse] = await Promise.all([
            fetch("/departments/", { headers }),
            fetch("/programmes/", { headers })
        ]);

        if (!departmentResponse.ok || !programmeResponse.ok) {
            throw new Error("Unable to load departments and programmes.");
        }

        const departments = await departmentResponse.json();
        const programmes = await programmeResponse.json();

        departments.forEach(department => {
            departmentSelect.add(
                new Option(department.name, department.id)
            );
        });

        departmentSelect.onchange = () => {
            programmeSelect.replaceChildren(
                new Option("Select Programme", "")
            );
            levelSelect.replaceChildren(
                new Option("Select Level", "")
            );
            levelSelect.disabled = true;

            const departmentId = Number(departmentSelect.value);

            programmes
                .filter(item => Number(item.department_id) === departmentId)
                .forEach(item => {
                    programmeSelect.add(
                        new Option(item.programme_name, item.id)
                    );
                });

            programmeSelect.disabled = !departmentId;
        };

        programmeSelect.onchange = async () => {
            levelSelect.replaceChildren(
                new Option("Select Level", "")
            );
            levelSelect.disabled = true;

            if (!programmeSelect.value) {
                return;
            }

            try {
                const response = await fetch(
                    "/student-management/options/levels?programme_id=" +
                    encodeURIComponent(programmeSelect.value),
                    { headers }
                );

                const levels = await response.json();

                if (!response.ok) {
                    throw new Error(
                        levels.detail || "Unable to load programme levels."
                    );
                }

                levels.forEach(level => {
                    levelSelect.add(
                        new Option(level.level_name, level.id)
                    );
                });

                levelSelect.disabled = levels.length === 0;

                if (levels.length === 0) {
                    enrollmentMessage.textContent =
                        "No active levels are available for this programme.";
                    enrollmentMessage.style.color = "red";
                } else {
                    enrollmentMessage.textContent = "";
                }

            } catch (error) {
                enrollmentMessage.textContent = error.message;
                enrollmentMessage.style.color = "red";
            }
        };

        enrollmentMessage.textContent = "";

    } catch (error) {
        enrollmentMessage.textContent = error.message;
        enrollmentMessage.style.color = "red";
    }
}

// CLOSE ENROLLMENT MODAL
document.getElementById("close-enrollment-modal")
    .addEventListener("click", () => {
        document.getElementById("enrollment-modal").style.display = "none";
        selectedApplicationNumber = null;
    });

// SUBMIT ENROLLMENT
document.getElementById("enrollment-form")
    .addEventListener("submit", async event => {
        event.preventDefault();

        const enrollmentMessage =
            document.getElementById("enrollment-message");
        const submitButton =
            document.getElementById("enrollment-submit");

        if (!selectedApplicationNumber) {
            enrollmentMessage.textContent = "No applicant selected.";
            enrollmentMessage.style.color = "red";
            return;
        }

        const payload = {
            department_id: Number(
                document.getElementById("enrollment-department").value
            ),
            programme_id: Number(
                document.getElementById("enrollment-programme").value
            ),
            level_id: Number(
                document.getElementById("enrollment-level").value
            ),
            academic_year: Number(
                document.getElementById("enrollment-year").value
            )
        };

        if (
            !payload.department_id ||
            !payload.programme_id ||
            !payload.level_id ||
            payload.academic_year < 2000 ||
            payload.academic_year > 2100
        ) {
            enrollmentMessage.textContent =
                "Please complete all academic placement fields correctly.";
            enrollmentMessage.style.color = "red";
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Enrolling...";

        try {
            const response = await fetch(
                `${API}/${encodeURIComponent(selectedApplicationNumber)}/enroll`,
                {
                    method: "POST",
                    headers: {
                        "Authorization": "Bearer " + token,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.detail || "Enrollment failed.");
            }

            document.getElementById("enrollment-modal").style.display = "none";
            selectedApplicationNumber = null;

            showMessage(
                result.message + " Registration: " +
                result.student.registration_number,
                true
            );

            await loadApplications();

        } catch (error) {
            enrollmentMessage.textContent = error.message;
            enrollmentMessage.style.color = "red";
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Confirm Enrollment";
        }
    });

// SEARCH APPLICATIONS
search.addEventListener("input", () => {
    const query = search.value.toLowerCase().trim();

    const filtered = applications.filter(app =>
        (app.full_name || "").toLowerCase().includes(query) ||
        (app.application_number || "").toLowerCase().includes(query)
    );

    renderApplications(filtered);
});

// REFRESH BUTTON
document.getElementById("refresh-applications")
    .addEventListener("click", loadApplications);

// ADMISSION STATISTICS
function updateAdmissionStats(data) {
    document.getElementById("stat-total").textContent = data.length;

    document.getElementById("stat-pending").textContent =
        data.filter(a => a.status === "Pending").length;

    document.getElementById("stat-approved").textContent =
        data.filter(a => a.status === "Approved").length;

    document.getElementById("stat-rejected").textContent =
        data.filter(a => a.status === "Rejected").length;

    document.getElementById("stat-enrolled").textContent =
        data.filter(a => a.status === "Enrolled").length;
}

// START ADMISSIONS
loadApplications();
