"use strict";

const API = "/student-promotions";
const token = sessionStorage.getItem("aum_admin_token");

const departmentSelect = document.getElementById("promotion-department");
const programmeSelect = document.getElementById("promotion-programme");
const levelSelect = document.getElementById("promotion-level");
const sessionSelect = document.getElementById("promotion-session");

const studentList = document.getElementById("promotion-student-list");
const historyList = document.getElementById("promotion-history-list");
const messageBox = document.getElementById("promotionMessage");

let promotionOptions = null;
let eligibleStudents = [];
let nextLevel = null;

function showMessage(message, type = "error") {
    messageBox.textContent = message;
    messageBox.className =
        "promotion-message " +
        (type === "success" ? "promotion-success" : "promotion-error");
    messageBox.style.display = "block";
}

function clearMessage() {
    messageBox.textContent = "";
    messageBox.style.display = "none";
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

async function apiRequest(url, options = {}) {
    if (!token) {
        throw new Error("Admin login is required. Please log in again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.headers || {})
        },
        cache: "no-store"
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        throw new Error("Your admin session is invalid or expired. Please log in again.");
    }

    if (!response.ok) {
        throw new Error(data.detail || "The request could not be completed.");
    }

    return data;
}

function fillSelect(select, items, placeholder, labelFunction) {
    select.innerHTML = `<option value="">${escapeHTML(placeholder)}</option>`;

    items.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = labelFunction(item);
        select.appendChild(option);
    });
}

async function loadOptions() {
    try {
        const data = await apiRequest(`${API}/options`);
        promotionOptions = data;

        fillSelect(
            departmentSelect,
            data.departments,
            "Select Department",
            item => item.name
        );

        fillSelect(
            sessionSelect,
            data.sessions.map(session => ({ id: session, name: session })),
            "Select Academic Session",
            item => item.name
        );

        if (data.sessions.includes("2026/2027")) {
            sessionSelect.value = "2026/2027";
        }
    } catch (error) {
        showMessage(error.message);
    }
}

departmentSelect.addEventListener("change", () => {
    const departmentId = Number(departmentSelect.value);

    const programmes = (promotionOptions?.programmes || []).filter(
        item => item.department_id === departmentId
    );

    fillSelect(programmeSelect, programmes, "Select Programme", item => item.name);
    programmeSelect.disabled = !programmes.length;
    levelSelect.innerHTML = '<option value="">Select Current Level</option>';
    levelSelect.disabled = true;
    resetStudents();
});

programmeSelect.addEventListener("change", () => {
    const programmeId = Number(programmeSelect.value);

    const levels = (promotionOptions?.levels || []).filter(
        item => item.programme_id === programmeId
    );

    fillSelect(levelSelect, levels, "Select Current Level", item => item.name);
    levelSelect.disabled = !levels.length;
    resetStudents();
});

sessionSelect.addEventListener("change", resetStudents);
levelSelect.addEventListener("change", resetStudents);

function resetStudents() {
    eligibleStudents = [];
    nextLevel = null;
    studentList.innerHTML =
        '<tr><td colspan="5">Load students after selecting all filters.</td></tr>';
    document.getElementById("promotion-student-count").textContent = "0 students";
    document.getElementById("promotion-next-level").textContent = "";
}

async function loadStudents() {
    clearMessage();

    const departmentId = departmentSelect.value;
    const programmeId = programmeSelect.value;
    const levelId = levelSelect.value;
    const session = sessionSelect.value;

    if (!departmentId || !programmeId || !levelId || !session) {
        showMessage("Please select department, programme, current level and academic session.");
        return;
    }

    studentList.innerHTML = '<tr><td colspan="5">Loading students...</td></tr>';

    try {
        const query = new URLSearchParams({
            department_id: departmentId,
            programme_id: programmeId,
            level_id: levelId,
            academic_session: session
        });

        const data = await apiRequest(`${API}/students?${query}`);

        eligibleStudents = data.students || [];
        nextLevel = data.next_level || null;

        document.getElementById("promotion-student-count").textContent =
            `${eligibleStudents.length} students`;

        document.getElementById("promotion-next-level").textContent =
            nextLevel
                ? `Selected students will be promoted to: ${nextLevel.name}`
                : (data.message || "No next level is available.");

        if (!eligibleStudents.length) {
            studentList.innerHTML =
                `<tr><td colspan="5">${escapeHTML(data.message || "No eligible students found.")}</td></tr>`;
            return;
        }

        studentList.innerHTML = eligibleStudents.map(student => `
            <tr>
                <td>
                    <input type="checkbox"
                           class="promotion-student-checkbox"
                           value="${student.id}"
                           aria-label="Select ${escapeHTML(student.full_name)}">
                </td>
                <td>${escapeHTML(student.registration_number || "---")}</td>
                <td>${escapeHTML(student.full_name)}</td>
                <td>${escapeHTML(student.email)}</td>
                <td>${escapeHTML(student.level_name)}</td>
            </tr>
        `).join("");

    } catch (error) {
        studentList.innerHTML = '<tr><td colspan="5">Unable to load students.</td></tr>';
        showMessage(error.message);
    }
}

function selectedStudentIds() {
    return Array.from(
        document.querySelectorAll(".promotion-student-checkbox:checked")
    ).map(input => Number(input.value));
}

document.getElementById("selectAllPromotionStudents").addEventListener("click", () => {
    document.querySelectorAll(".promotion-student-checkbox").forEach(input => {
        input.checked = true;
    });
});

document.getElementById("clearPromotionSelection").addEventListener("click", () => {
    document.querySelectorAll(".promotion-student-checkbox").forEach(input => {
        input.checked = false;
    });
});

document.getElementById("loadPromotionStudents").addEventListener("click", loadStudents);

document.getElementById("promoteSelectedStudents").addEventListener("click", async () => {
    clearMessage();

    const studentIds = selectedStudentIds();
    const programmeId = Number(programmeSelect.value);
    const levelId = Number(levelSelect.value);
    const session = sessionSelect.value;

    if (!studentIds.length) {
        showMessage("Select at least one student to promote.");
        return;
    }

    if (!nextLevel || !programmeId || !levelId || !session) {
        showMessage("Load eligible students and verify the next level first.");
        return;
    }

    if (!window.confirm(
        `Promote ${studentIds.length} selected student(s) to ${nextLevel.name} for ${session}?`
    )) {
        return;
    }

    const button = document.getElementById("promoteSelectedStudents");
    button.disabled = true;
    button.textContent = "Processing...";

    try {
        const result = await apiRequest(`${API}/promote`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                student_ids: studentIds,
                programme_id: programmeId,
                from_level_id: levelId,
                academic_session: session,
                reason: document.getElementById("promotion-reason").value.trim()
            })
        });

        showMessage(result.message, "success");
        await loadStudents();
        await loadHistory();

    } catch (error) {
        showMessage(error.message);
    } finally {
        button.disabled = false;
        button.textContent = "Promote Selected Students";
    }
});

async function loadHistory() {
    historyList.innerHTML = '<tr><td colspan="7">Loading history...</td></tr>';

    try {
        const query = new URLSearchParams();

        if (sessionSelect.value) {
            query.set("academic_session", sessionSelect.value);
        }

        if (programmeSelect.value) {
            query.set("programme_id", programmeSelect.value);
        }

        const data = await apiRequest(`${API}/history?${query}`);

        if (!data.length) {
            historyList.innerHTML =
                '<tr><td colspan="7">No promotion records found.</td></tr>';
            return;
        }

        historyList.innerHTML = data.map(item => `
            <tr>
                <td>${escapeHTML(item.promoted_at ? new Date(item.promoted_at).toLocaleDateString() : "---")}</td>
                <td>${escapeHTML(item.registration_number || "---")}</td>
                <td>${escapeHTML(item.full_name)}</td>
                <td>${escapeHTML(item.programme_name)}</td>
                <td>${escapeHTML(item.from_level_name)}</td>
                <td>${escapeHTML(item.to_level_name)}</td>
                <td>${escapeHTML(item.academic_session)}</td>
            </tr>
        `).join("");

    } catch (error) {
        historyList.innerHTML =
            '<tr><td colspan="7">Unable to load history.</td></tr>';
        showMessage(error.message);
    }
}

document.getElementById("loadPromotionHistory").addEventListener("click", loadHistory);

loadOptions().then(loadHistory);
