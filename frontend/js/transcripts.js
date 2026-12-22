"use strict";

const TRANSCRIPT_API = "/transcripts/student/";

const transcriptMessage = document.getElementById("transcript-message");
const transcriptResult = document.getElementById("transcript-result");
const studentIdInput = document.getElementById("student-id");
const loadTranscriptButton = document.getElementById("load-transcript");

function transcriptHeaders() {
    const token = sessionStorage.getItem("aum_admin_token");

    return {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
    };
}

function showTranscriptMessage(message, isError = false) {
    transcriptMessage.textContent = message;
    transcriptMessage.style.color = isError ? "#c62828" : "#075b40";
}

function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value ?? "---";
    row.appendChild(cell);
}

async function loadTranscript() {
    const studentId = studentIdInput.value.trim();

    if (!studentId || Number(studentId) < 1) {
        showTranscriptMessage("Please enter a valid Student ID.", true);
        return;
    }

    const token = sessionStorage.getItem("aum_admin_token");

    if (!token) {
        showTranscriptMessage(
            "Admin login session not found. Please log in again.",
            true
        );
        return;
    }

    loadTranscriptButton.disabled = true;
    loadTranscriptButton.textContent = "Loading...";
    transcriptResult.style.display = "none";

    try {
        const response = await fetch(
            TRANSCRIPT_API + encodeURIComponent(studentId),
            {
                method: "GET",
                headers: transcriptHeaders()
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Unable to retrieve student transcript."
            );
        }

        displayTranscript(data);

        transcriptResult.style.display = "block";
        showTranscriptMessage("Transcript loaded successfully.");

    } catch (error) {
        showTranscriptMessage(error.message, true);
    } finally {
        loadTranscriptButton.disabled = false;
        loadTranscriptButton.textContent = "View Transcript";
    }
}

function displayTranscript(data) {
    const student = data.student || {};
    const results = data.results || [];

    document.getElementById("transcript-name").textContent =
        student.full_name || "---";

    document.getElementById("transcript-reg").textContent =
        student.registration_number || "---";

    document.getElementById("transcript-student-id").textContent =
        student.id ?? "---";

    document.getElementById("transcript-course").textContent =
        student.course || "---";

    document.getElementById("transcript-total").textContent =
        data.total_courses ?? results.length;

    const records = document.getElementById("transcript-records");
    records.replaceChildren();

    if (results.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 10;
        cell.textContent = "No examination results available for this student.";

        row.appendChild(cell);
        records.appendChild(row);
        return;
    }

    results.forEach((result, index) => {
        const row = document.createElement("tr");

        addCell(row, index + 1);
        addCell(row, result.course_code);
        addCell(row, result.course_name);
        addCell(row, result.academic_session);
        addCell(row, result.semester);
        addCell(row, result.ca_score);
        addCell(row, result.examination_score);
        addCell(row, result.total_score);
        addCell(row, result.grade);
        addCell(row, result.remark);

        records.appendChild(row);
    });
}

loadTranscriptButton.addEventListener("click", loadTranscript);

studentIdInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        loadTranscript();
    }
});
