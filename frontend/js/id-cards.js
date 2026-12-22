const CARD_API = "/id-cards";
const token = sessionStorage.getItem("aum_admin_token");

const personType = document.getElementById("person-type");
const personSelect = document.getElementById("person-select");
const personLabel = document.getElementById("person-label");
const photoInput = document.getElementById("person-photo");
const photoPreview = document.getElementById("preview-photo");
const photoPlaceholder = document.getElementById("photo-placeholder");
const message = document.getElementById("card-message");

const issueDate = document.getElementById("issue-date");
const expiryDate = document.getElementById("expiry-date");
const generateButton = document.getElementById("generate-card");
const printButton = document.getElementById("print-card");
const resetButton = document.getElementById("reset-card");

const preview = {
    name: document.getElementById("preview-name"),
    identifier: document.getElementById("preview-reg"),
    programme: document.getElementById("preview-course"),
    year: document.getElementById("preview-year"),
    cardNumber: document.getElementById("preview-card-number"),
    status: document.getElementById("preview-status"),
    backCardNumber: document.getElementById("preview-back-card-number"),
    issueDate: document.getElementById("preview-issue-date"),
    expiryDate: document.getElementById("preview-expiry-date"),
    backStatus: document.getElementById("preview-back-status"),
    qr: document.getElementById("qr-image"),
    qrCaption: document.getElementById("qr-caption")
};

let records = [];
let currentCard = null;
let currentPhotoURL = null;

const today = new Date();
const nextYear = new Date(today);
nextYear.setFullYear(nextYear.getFullYear() + 1);

function formatDate(date) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

function displayDate(value) {
    if (!value) return "---";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

issueDate.value = formatDate(today);
expiryDate.value = formatDate(nextYear);

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "#16834a" : "#b42318";
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Authorization": `Bearer ${token}`,
            ...(options.body instanceof FormData ? {} : {"Content-Type": "application/json"}),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const error = new Error(
            data.detail || `Request failed: ${response.status}`
        );
        error.status = response.status;
        throw error;
    }

    return data;
}

function getTypeConfig(type) {
    const configs = {
        student: {
            label: "Student",
            listUrl: "/student-management/",
            cardUrl: id => `${CARD_API}/student/${id}`,
            createUrl: `${CARD_API}/`,
            idField: "student_id",
            identifier: "registration_number",
            displayIdentifier: "Registration No",
            programmeLabel: "Programme",
            yearLabel: "Admission Year",
            cardTitle: "STUDENT IDENTITY CARD",
            footer: "OFFICIAL STUDENT IDENTIFICATION CARD"
        },
        staff: {
            label: "Staff",
            listUrl: "/staff/",
            cardUrl: id => `${CARD_API}/staff/${id}`,
            createUrl: `${CARD_API}/staff/`,
            idField: "staff_id",
            identifier: "employee_id",
            displayIdentifier: "Employee ID",
            programmeLabel: "Designation",
            yearLabel: "Department",
            cardTitle: "STAFF IDENTITY CARD",
            footer: "OFFICIAL STAFF IDENTIFICATION CARD"
        },
        lecturer: {
            label: "Lecturer",
            listUrl: "/lecturers/",
            cardUrl: id => `${CARD_API}/lecturers/${id}`,
            createUrl: `${CARD_API}/lecturers/`,
            idField: "lecturer_id",
            identifier: "lecturer_id",
            displayIdentifier: "Lecturer ID",
            programmeLabel: "Qualification",
            yearLabel: "Department",
            cardTitle: "LECTURER IDENTITY CARD",
            footer: "OFFICIAL LECTURER IDENTIFICATION CARD"
        }
    };

    return configs[type];
}

function getRecordIdentifier(record, type) {
    const config = getTypeConfig(type);
    return record[config.identifier] || "---";
}

function getRecordDepartment(record, type) {
    if (type === "student") {
        return record.programme_name ||
            record.programme ||
            record.course ||
            "---";
    }

    if (type === "staff") {
        return record.department || "---";
    }

    return record.department_name ||
        (record.department_id ? `Department ID ${record.department_id}` : "---");
}

function setCardLabels(type) {
    const config = getTypeConfig(type);

    personLabel.textContent = `Select ${config.label}`;
    document.getElementById("identifier-label").textContent =
        `${config.displayIdentifier}:`;
    document.getElementById("programme-label").textContent =
        `${config.programmeLabel}:`;
    document.getElementById("year-label").textContent =
        `${config.yearLabel}:`;

    document.getElementById("front-card-title").textContent =
        config.cardTitle;
    document.getElementById("back-card-title").textContent =
        `${config.label.toUpperCase()} CARD VERIFICATION`;
    document.getElementById("front-footer").textContent =
        config.footer;
}

function clearPreview() {
    currentCard = null;

    preview.name.textContent = "Not Selected";
    preview.identifier.textContent = "---";
    preview.programme.textContent = "---";
    preview.year.textContent = "---";
    preview.cardNumber.textContent = "Not Issued";
    preview.status.textContent = "NOT ISSUED";

    preview.backCardNumber.textContent = "Not Issued";
    preview.issueDate.textContent = "---";
    preview.expiryDate.textContent = "---";
    preview.backStatus.textContent = "NOT ISSUED";

    preview.qr.removeAttribute("src");
    preview.qr.style.display = "none";
    preview.qrCaption.textContent =
        "QR Code will appear after card generation.";

    photoPreview.removeAttribute("src");
    photoPreview.style.display = "none";
    photoPlaceholder.style.display = "block";

    if (currentPhotoURL) {
        URL.revokeObjectURL(currentPhotoURL);
        currentPhotoURL = null;
    }

    photoInput.value = "";
}

function setPersonDetails(record, type) {
    preview.name.textContent = record.full_name || "---";
    preview.identifier.textContent =
        getRecordIdentifier(record, type);

    if (type === "student") {
        preview.programme.textContent =
            getRecordDepartment(record, type);

        preview.year.textContent =
            record.admission_year ||
            record.registration_year ||
            "---";
    } else if (type === "staff") {
        preview.programme.textContent =
            record.designation || "---";

        preview.year.textContent =
            record.department || "---";
    } else {
        preview.programme.textContent =
            record.qualification || "---";

        preview.year.textContent =
            getRecordDepartment(record, type);
    }

    setCardLabels(type);
}

function getCardStatus(card) {
    const status = String(card.status || "active").toLowerCase();

    if (status === "suspended") return "SUSPENDED";

    if (card.expiry_date && card.expiry_date < formatDate(new Date())) {
        return "EXPIRED";
    }

    if (status === "expired") return "EXPIRED";
    if (status === "active") return "VALID";

    return status.toUpperCase();
}

function displayCard(card) {
    currentCard = card;

    const cardNumber = card.card_number || "---";
    const statusText = getCardStatus(card);

    preview.cardNumber.textContent = cardNumber;
    preview.status.textContent = statusText;

    preview.backCardNumber.textContent = cardNumber;
    preview.issueDate.textContent = displayDate(card.issue_date);
    preview.expiryDate.textContent = displayDate(card.expiry_date);
    preview.backStatus.textContent = statusText;

    if (card.passport_url) {
        photoPreview.src = card.passport_url;
        photoPreview.style.display = "block";
        photoPlaceholder.style.display = "none";
    }

    const verificationURL =
        `${window.location.origin}/verify-id/${encodeURIComponent(cardNumber)}`;

    preview.qr.src =
        "https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=" +
        encodeURIComponent(verificationURL);

    preview.qr.style.display = "block";
    preview.qrCaption.textContent = `Scan to verify: ${cardNumber}`;

    showMessage("Identification card is ready.", true);
}

async function loadRecords() {
    const type = personType.value;
    const config = getTypeConfig(type);

    personSelect.disabled = true;
    personSelect.innerHTML =
        `<option value="">Loading ${config.label.toLowerCase()} records...</option>`;

    try {
        const data = await apiRequest(config.listUrl);

        records = Array.isArray(data)
            ? data
            : (data.students || data.staff || data.lecturers || []);

        if (type === "staff") {
            records = records.filter(item =>
                String(item.status || "").toLowerCase() === "active"
            );
        }

        if (type === "lecturer") {
            records = records.filter(item => item.is_active === true);
        }

        personSelect.innerHTML =
            `<option value="">Select ${config.label}</option>`;

        if (records.length === 0) {
            personSelect.innerHTML =
                `<option value="">No active ${config.label.toLowerCase()} records found</option>`;
            showMessage(`No active ${config.label.toLowerCase()} records found.`);
            return;
        }

        records.forEach(record => {
            const option = document.createElement("option");
            option.value = record.id;

            option.textContent =
                `${record.full_name || "Unknown"} - ${getRecordIdentifier(record, type)}`;

            personSelect.appendChild(option);
        });

        showMessage(`${config.label} records loaded successfully.`, true);
    } finally {
        personSelect.disabled = false;
    }
}

async function loadSelectedPerson() {
    const type = personType.value;
    const record = records.find(
        item => String(item.id) === String(personSelect.value)
    );

    clearPreview();

    if (!record) return;

    setPersonDetails(record, type);

    try {
        const existing = await apiRequest(
            getTypeConfig(type).cardUrl(record.id)
        );

        displayCard(existing);
        showMessage(
            `This ${getTypeConfig(type).label.toLowerCase()} already has an ID card.`,
            true
        );
    } catch (error) {
        if (error.status === 404) {
            showMessage(
                `${getTypeConfig(type).label} selected. Ready to generate an ID card.`,
                true
            );
        } else {
            showMessage(error.message);
        }
    }
}

personType.addEventListener("change", async function () {
    clearPreview();
    personSelect.value = "";
    records = [];
    setCardLabels(personType.value);

    if (!token) return;

    try {
        await loadRecords();
    } catch (error) {
        console.error(error);
        personSelect.innerHTML =
            '<option value="">Unable to load records</option>';
        showMessage(error.message);
    }
});

personSelect.addEventListener("change", loadSelectedPerson);

photoInput.addEventListener("change", function () {
    const file = this.files[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        showMessage("Please select a JPG, PNG or WEBP image.");
        this.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showMessage("Image must not exceed 5MB.");
        this.value = "";
        return;
    }

    if (currentPhotoURL) {
        URL.revokeObjectURL(currentPhotoURL);
    }

    currentPhotoURL = URL.createObjectURL(file);
    photoPreview.src = currentPhotoURL;
    photoPreview.style.display = "block";
    photoPlaceholder.style.display = "none";

    showMessage("Photograph preview loaded. It is not saved to the database.", true);
});

generateButton.addEventListener("click", async function () {
    const type = personType.value;
    const config = getTypeConfig(type);
    const recordId = personSelect.value;

    if (!recordId) {
        showMessage(`Please select a ${config.label.toLowerCase()} first.`);
        return;
    }

    if (!issueDate.value || !expiryDate.value) {
        showMessage("Please enter issue and expiry dates.");
        return;
    }

    if (expiryDate.value <= issueDate.value) {
        showMessage("Expiry date must be after issue date.");
        return;
    }

    if (currentCard) {
        showMessage("This person already has an ID card.");
        return;
    }

    const payload = {
        [config.idField]: Number(recordId),
        passport_url: null,
        issue_date: issueDate.value,
        expiry_date: expiryDate.value
    };

    try {
        generateButton.disabled = true;
        generateButton.textContent = "Generating...";

        const card = await apiRequest(config.createUrl, {
            method: "POST",
            body: JSON.stringify(payload)
        });

        let savedCard = card;

        if (type === "staff" && photoInput.files[0]) {
            const formData = new FormData();
            formData.append("photo", photoInput.files[0]);

            try {
                const photoResult = await apiRequest(
                    `${CARD_API}/staff/${recordId}/photo`,
                    {
                        method: "POST",
                        body: formData
                    }
                );

                savedCard = {
                    ...card,
                    passport_url: photoResult.passport_url
                };
            } catch (photoError) {
                displayCard(card);
                showMessage(
                    `ID card created, but photo upload failed: ${photoError.message}`
                );
                return;
            }
        }

        displayCard(savedCard);
        if (savedCard.passport_url) {
            showMessage("ID card and photograph saved successfully.", true);
        }

    } catch (error) {
        console.error(error);
        showMessage(error.message);

    } finally {
        generateButton.disabled = false;
        generateButton.textContent = "Generate ID Card";
    }
});

printButton.addEventListener("click", function () {
    if (!personSelect.value) {
        showMessage("Please select a person first.");
        return;
    }

    if (!currentCard) {
        showMessage("Generate or load the person's ID card first.");
        return;
    }

    if (!preview.qr.complete || !preview.qr.naturalWidth) {
        showMessage("Please wait for the QR code to load.");
        return;
    }

    window.print();
});

resetButton.addEventListener("click", function () {
    personSelect.value = "";
    clearPreview();
    showMessage("ID card preview has been reset.", true);
});

async function start() {
    setCardLabels(personType.value);

    if (!token) {
        personSelect.innerHTML =
            '<option value="">Please login as administrator</option>';
        personSelect.disabled = true;
        showMessage("Administrator login is required.");
        return;
    }

    try {
        await loadRecords();
    } catch (error) {
        console.error(error);
        personSelect.innerHTML =
            '<option value="">Unable to load records</option>';
        showMessage(error.message);
    }
}

start();
