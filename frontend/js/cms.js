"use strict";

// ==========================================
// AUMCHST WEBSITE CONTENT MANAGEMENT
// ==========================================

const CMS_API = "/cms";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

let cmsContents = [];
let editingContentId = null;

const $ = id => document.getElementById(id);

function cmsRequest(url, options = {}) {
    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (ADMIN_TOKEN) {
        headers.Authorization = `Bearer ${ADMIN_TOKEN}`;
    }

    return fetch(url, { ...options, headers }).then(async response => {
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(data.detail || "CMS request failed.");
        }

        return data;
    });
}

function showCMSMessage(message, isError = false) {
    const box = $("cmsMessage");
    box.textContent = message;
    box.style.color = isError ? "#b42318" : "#087443";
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

// ==========================================
// LOAD WEBSITE CONTENT
// ==========================================

async function loadCMSContents() {
    const page = $("cmsFilterPage").value;
    const published = $("cmsFilterStatus").value;

    const params = new URLSearchParams();

    if (page) params.set("page", page);
    if (published !== "") params.set("published", published);

    const query = params.toString();
    const url = query ? `${CMS_API}/?${query}` : `${CMS_API}/`;

    try {
        cmsContents = await cmsRequest(url);
        renderCMSContents();
    } catch (error) {
        showCMSMessage(error.message, true);
    }
}

// ==========================================
// DISPLAY CONTENT
// ==========================================

function renderCMSContents() {
    const tbody = $("cmsTableBody");

    if (!cmsContents.length) {
        tbody.innerHTML =
            '<tr><td colspan="6">No website content found.</td></tr>';
        return;
    }

    tbody.innerHTML = cmsContents.map(item => `
        <tr>
            <td>${escapeHTML(item.page)}</td>
            <td>${escapeHTML(item.section)}</td>
            <td>${escapeHTML(item.title)}</td>
            <td>${item.image_path
                ? escapeHTML(item.image_path)
                : "No image"}</td>
            <td>${item.is_published ? "Published" : "Draft"}</td>
            <td>
                <button type="button"
                    onclick="editCMSContent(${item.id})">
                    Edit
                </button>

                <button type="button"
                    onclick="toggleCMSPublish(${item.id})">
                    ${item.is_published ? "Unpublish" : "Publish"}
                </button>

                <button type="button"
                    class="cms-danger"
                    onclick="deleteCMSContent(${item.id})">
                    Delete
                </button>
            </td>
        </tr>
    `).join("");
}

// ==========================================
// CREATE / UPDATE CONTENT
// ==========================================

$("cmsForm").addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
        page: $("cmsPage").value.trim(),
        section: $("cmsSection").value.trim(),
        title: $("cmsTitle").value.trim(),
        content: $("cmsContent").value,
        image_path: $("cmsImage").value.trim() || null,
        is_published: $("cmsPublished").value === "true"
    };

    try {
        if (editingContentId === null) {
            await cmsRequest(`${CMS_API}/`, {
                method: "POST",
                body: JSON.stringify(payload)
            });

            showCMSMessage("Website content created successfully.");
        } else {
            await cmsRequest(`${CMS_API}/${editingContentId}`, {
                method: "PUT",
                body: JSON.stringify(payload)
            });

            showCMSMessage("Website content updated successfully.");
        }

        resetCMSForm();
        await loadCMSContents();

    } catch (error) {
        showCMSMessage(error.message, true);
    }
});

// ==========================================
// EDIT CONTENT
// ==========================================

window.editCMSContent = function(id) {
    const item = cmsContents.find(content => content.id === id);

    if (!item) return;

    editingContentId = id;

    $("cmsPage").value = item.page;
    $("cmsSection").value = item.section;
    $("cmsTitle").value = item.title;
    $("cmsContent").value = item.content || "";
    $("cmsImage").value = item.image_path || "";
    $("cmsPublished").value = String(item.is_published);

    $("cmsFormTitle").textContent = "Update Website Content";
    $("cmsSubmitButton").textContent = "Save Changes";
    $("cmsCancelEdit").hidden = false;

    window.scrollTo({ top: 0, behavior: "smooth" });
};

function resetCMSForm() {
    editingContentId = null;

    $("cmsForm").reset();

    $("cmsFormTitle").textContent = "Add Website Content";
    $("cmsSubmitButton").textContent = "Save Content";
    $("cmsCancelEdit").hidden = true;
}

$("cmsCancelEdit").addEventListener("click", resetCMSForm);

// ==========================================
// PUBLISH / UNPUBLISH
// ==========================================

window.toggleCMSPublish = async function(id) {
    const item = cmsContents.find(content => content.id === id);

    if (!item) return;

    const newStatus = !item.is_published;

    try {
        await cmsRequest(
            `${CMS_API}/${id}/publish?published=${newStatus}`,
            { method: "PATCH" }
        );

        showCMSMessage(
            newStatus
                ? "Content published successfully."
                : "Content unpublished successfully."
        );

        await loadCMSContents();

    } catch (error) {
        showCMSMessage(error.message, true);
    }
};

// ==========================================
// DELETE CONTENT
// ==========================================

window.deleteCMSContent = async function(id) {
    if (!confirm("Are you sure you want to delete this content?")) {
        return;
    }

    try {
        await cmsRequest(`${CMS_API}/${id}`, {
            method: "DELETE"
        });

        showCMSMessage("Website content deleted successfully.");

        if (editingContentId === id) {
            resetCMSForm();
        }

        await loadCMSContents();

    } catch (error) {
        showCMSMessage(error.message, true);
    }
};

// ==========================================
// FILTERS
// ==========================================

$("cmsApplyFilter").addEventListener(
    "click",
    loadCMSContents
);

$("cmsResetFilter").addEventListener("click", () => {
    $("cmsFilterPage").value = "";
    $("cmsFilterStatus").value = "";
    loadCMSContents();
});

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
    if (!ADMIN_TOKEN) {
        showCMSMessage(
            "Admin session not found. Please log in again.",
            true
        );
        return;
    }

    loadCMSContents();
});
