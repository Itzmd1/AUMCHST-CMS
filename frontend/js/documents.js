"use strict";

// ==========================================
// AUMCHST DOCUMENT MANAGEMENT
// ==========================================

const DOCUMENT_API = "/documents";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

const $ = id => document.getElementById(id);

let documents = [];
let searchTimer;

// ==========================================
// API REQUEST
// ==========================================

async function documentRequest(url, options = {}) {
    if (!ADMIN_TOKEN) {
        throw new Error("Admin login required. Please log in again.");
    }

    const headers = {
        "Authorization": `Bearer ${ADMIN_TOKEN}`,
        ...(options.headers || {})
    };

    const response = await fetch(url, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Document request failed.");
    }

    return data;
}

// ==========================================
// MESSAGE
// ==========================================

function showDocumentMessage(message, type = "success") {
    const box = $("documentMessage");
    box.textContent = message;
    box.className = `message ${type}`;

    setTimeout(() => {
        box.textContent = "";
    }, 5000);
}

// ==========================================
// SAFE HTML
// ==========================================

function escapeDocumentHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

// ==========================================
// SUMMARY
// ==========================================

async function loadDocumentSummary() {
    const data = await documentRequest(`${DOCUMENT_API}/summary`);

    $("totalDocuments").textContent = data.total_documents ?? 0;
    $("activeDocuments").textContent = data.active_documents ?? 0;
    $("archivedDocuments").textContent = data.archived_documents ?? 0;
}

// ==========================================
// LOAD DOCUMENTS
// ==========================================

async function loadDocuments() {
    const params = new URLSearchParams();

    const search = $("searchDocument").value.trim();
    const type = $("filterDocumentType").value;
    const status = $("filterDocumentStatus").value;

    if (search) params.set("search", search);
    if (type) params.set("document_type", type);
    if (status) params.set("status", status);

    const tbody = $("documentsTable");
    tbody.innerHTML = '<tr><td colspan="9">Loading...</td></tr>';

    try {
        documents = await documentRequest(
            `${DOCUMENT_API}/?${params.toString()}`
        );

        renderDocuments();

    } catch (error) {
        tbody.innerHTML =
            '<tr><td colspan="9">Unable to load documents.</td></tr>';

        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// RENDER DOCUMENTS
// ==========================================

function renderDocuments() {
    const tbody = $("documentsTable");

    if (!documents.length) {
        tbody.innerHTML =
            '<tr><td colspan="9">No documents found.</td></tr>';
        return;
    }

    tbody.innerHTML = documents.map(item => {
        const date = item.created_at
            ? new Date(item.created_at).toLocaleDateString()
            : "-";

        const owner = item.owner_type
            ? `${item.owner_type} #${item.owner_id ?? ""}`
            : "General";

        const archiveButton = item.status === "active"
            ? `<button class="btn btn-secondary"
                onclick="archiveDocument(${Number(item.id)})">
                Archive
               </button>`
            : `<button class="btn btn-secondary"
                onclick="restoreDocument(${Number(item.id)})">
                Restore
               </button>`;

        return `
            <tr>
                <td>${escapeDocumentHTML(item.document_number)}</td>
                <td>${escapeDocumentHTML(item.title)}</td>
                <td>${escapeDocumentHTML(item.document_type)}</td>
                <td>${escapeDocumentHTML(item.uploaded_by)}</td>
                <td>${escapeDocumentHTML(owner)}</td>
                <td>${escapeDocumentHTML(item.academic_session || "-")}</td>
                <td>
                    <span class="status ${escapeDocumentHTML(item.status)}">
                        ${escapeDocumentHTML(item.status)}
                    </span>
                </td>
                <td>${escapeDocumentHTML(date)}</td>
                <td>
                    <div class="actions">
                        <button class="btn btn-primary"
                            onclick="downloadDocument(${Number(item.id)})">
                            Download
                        </button>
                        ${archiveButton}
                        <button class="btn btn-danger"
                            onclick="deleteDocument(${Number(item.id)})">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

// ==========================================
// UPLOAD DOCUMENT
// ==========================================

$("documentUploadForm").addEventListener("submit", async event => {
    event.preventDefault();

    const file = $("documentFile").files[0];

    if (!file) {
        showDocumentMessage("Please select a document file.", "error");
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        showDocumentMessage("Maximum file size is 10 MB.", "error");
        return;
    }

    const formData = new FormData();

    formData.append("title", $("documentTitle").value.trim());
    formData.append("document_type", $("documentType").value);
    formData.append("uploaded_by", $("uploadedBy").value.trim());
    formData.append("file", file);

    const ownerType = $("ownerType").value;
    const ownerId = $("ownerId").value.trim();
    const academicSession = $("academicSession").value.trim();

    if (ownerType) formData.append("owner_type", ownerType);
    if (ownerId) formData.append("owner_id", ownerId);
    if (academicSession) {
        formData.append("academic_session", academicSession);
    }

    const button = $("uploadDocumentBtn");
    button.disabled = true;
    button.textContent = "Uploading...";

    try {
        const result = await documentRequest(
            `${DOCUMENT_API}/upload`,
            {
                method: "POST",
                body: formData
            }
        );

        showDocumentMessage(
            result.message || "Document uploaded successfully."
        );

        $("documentUploadForm").reset();

        await refreshDocumentPage();

    } catch (error) {
        showDocumentMessage(error.message, "error");

    } finally {
        button.disabled = false;
        button.textContent = "Upload Document";
    }
});

// ==========================================
// DOWNLOAD DOCUMENT
// ==========================================

async function downloadDocument(id) {
    try {
        const response = await fetch(
            `${DOCUMENT_API}/download/${id}`,
            {
                headers: {
                    "Authorization": `Bearer ${ADMIN_TOKEN}`
                }
            }
        );

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || "Download failed.");
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = `AUMCHST-document-${id}`;
        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

    } catch (error) {
        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// ARCHIVE DOCUMENT
// ==========================================

async function archiveDocument(id) {
    if (!confirm("Archive this document?")) return;

    try {
        await documentRequest(
            `${DOCUMENT_API}/${id}/archive`,
            { method: "PATCH" }
        );

        showDocumentMessage("Document archived successfully.");
        await refreshDocumentPage();

    } catch (error) {
        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// RESTORE DOCUMENT
// ==========================================

async function restoreDocument(id) {
    try {
        await documentRequest(
            `${DOCUMENT_API}/${id}/restore`,
            { method: "PATCH" }
        );

        showDocumentMessage("Document restored successfully.");
        await refreshDocumentPage();

    } catch (error) {
        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// DELETE DOCUMENT
// ==========================================

async function deleteDocument(id) {
    if (!confirm(
        "Delete this document permanently? The stored file will also be deleted."
    )) return;

    try {
        await documentRequest(
            `${DOCUMENT_API}/${id}`,
            { method: "DELETE" }
        );

        showDocumentMessage("Document deleted successfully.");
        await refreshDocumentPage();

    } catch (error) {
        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// REFRESH PAGE
// ==========================================

async function refreshDocumentPage() {
    try {
        await Promise.all([
            loadDocumentSummary(),
            loadDocuments()
        ]);
    } catch (error) {
        showDocumentMessage(error.message, "error");
    }
}

// ==========================================
// EVENTS
// ==========================================

$("refreshDocuments").addEventListener(
    "click",
    refreshDocumentPage
);

$("filterDocumentType").addEventListener(
    "change",
    loadDocuments
);

$("filterDocumentStatus").addEventListener(
    "change",
    loadDocuments
);

$("searchDocument").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadDocuments, 400);
});

// ==========================================
// START
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    refreshDocumentPage();
});
