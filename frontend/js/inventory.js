"use strict";

// ==========================================
// AUMCHST INVENTORY MANAGEMENT
// ==========================================

const INVENTORY_API = "/inventory";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

let inventoryItems = [];
let editingItemId = null;

const $ = id => document.getElementById(id);


// ==========================================
// API REQUEST
// ==========================================

async function inventoryRequest(url, options = {}) {
    const headers = {
        ...(options.body ? {"Content-Type": "application/json"} : {}),
        ...(ADMIN_TOKEN ? {"Authorization": `Bearer ${ADMIN_TOKEN}`} : {}),
        ...(options.headers || {})
    };

    const response = await fetch(url, {
        ...options,
        headers
    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        throw new Error(
            data.detail || data.message || "Request failed."
        );
    }

    return data;
}


// ==========================================
// MESSAGE
// ==========================================

function inventoryMessage(message, type = "success") {
    const box = $("inventory-message");

    box.textContent = message;
    box.style.display = "block";
    box.style.color = type === "error" ? "#b00020" : "#087443";
    box.style.background = type === "error" ? "#ffe8e8" : "#e7f6ed";

    box.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
}


// ==========================================
// FORM RESET
// ==========================================

function resetInventoryForm() {
    $("inventory-form").reset();

    editingItemId = null;

    $("item-code").disabled = false;
    $("item-quantity").disabled = false;

    $("inventory-form-title").textContent =
        "Register New Inventory Item";

    $("inventory-save-button").textContent =
        "Register Item";

    $("inventory-cancel-edit").style.display = "none";

    $("item-quantity").value = 0;
    $("item-minimum").value = 5;
    $("item-price").value = 0;
}


// ==========================================
// REGISTER / UPDATE ITEM
// ==========================================

$("inventory-form").addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("inventory-save-button");
    button.disabled = true;

    try {
        const data = {
            item_code: $("item-code").value.trim(),
            item_name: $("item-name").value.trim(),
            category: $("item-category").value.trim(),
            description: $("item-description").value.trim() || null,
            quantity: Number($("item-quantity").value),
            minimum_stock: Number($("item-minimum").value),
            unit: $("item-unit").value.trim(),
            unit_price: Number($("item-price").value),
            supplier_name: $("item-supplier").value.trim() || null,
            storage_location: $("item-location").value.trim() || null
        };

        let result;

        if (editingItemId) {
            const updateData = {
                item_name: data.item_name,
                category: data.category,
                description: data.description,
                minimum_stock: data.minimum_stock,
                unit: data.unit,
                unit_price: data.unit_price,
                supplier_name: data.supplier_name,
                storage_location: data.storage_location
            };

            result = await inventoryRequest(
                `${INVENTORY_API}/${editingItemId}`,
                {
                    method: "PUT",
                    body: JSON.stringify(updateData)
                }
            );

        } else {
            result = await inventoryRequest(
                `${INVENTORY_API}/`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );
        }

        inventoryMessage(
            result.message || "Inventory item saved successfully."
        );

        resetInventoryForm();
        await refreshInventory();

    } catch (error) {
        inventoryMessage(error.message, "error");
    } finally {
        button.disabled = false;
    }
});


$("inventory-cancel-edit").addEventListener(
    "click",
    resetInventoryForm
);


// ==========================================
// LOAD INVENTORY
// ==========================================

async function loadInventory() {
    const params = new URLSearchParams();

    const search = $("inventory-search").value.trim();
    const category = $("inventory-category-filter").value;
    const status = $("inventory-status-filter").value;

    if (search) params.set("search", search);
    if (category) params.set("category", category);
    if (status) params.set("status", status);

    $("inventory-table").innerHTML =
        '<tr><td colspan="10">Loading inventory...</td></tr>';

    try {
        inventoryItems = await inventoryRequest(
            `${INVENTORY_API}/?${params.toString()}`
        );

        displayInventory(inventoryItems);
        populateMovementItems();

    } catch (error) {
        $("inventory-table").innerHTML =
            `<tr><td colspan="10">${escapeHTML(error.message)}</td></tr>`;

        inventoryMessage(error.message, "error");
    }
}


// ==========================================
// DISPLAY INVENTORY
// ==========================================

function displayInventory(items) {
    const tbody = $("inventory-table");
    tbody.innerHTML = "";

    if (!items.length) {
        tbody.innerHTML =
            '<tr><td colspan="10">No inventory items found.</td></tr>';
        return;
    }

    items.forEach(item => {
        const row = document.createElement("tr");

        const values = [
            item.item_code,
            item.item_name,
            item.category,
            item.quantity,
            item.minimum_stock,
            item.unit,
            formatMoney(item.unit_price),
            formatMoney(item.stock_value),
            item.status
        ];

        values.forEach((value, index) => {
            const cell = document.createElement("td");
            cell.textContent = String(value ?? "---");

            if (index === 3 && item.low_stock) {
                cell.style.color = "#b42318";
                cell.style.fontWeight = "bold";
            }

            row.appendChild(cell);
        });

        const actions = document.createElement("td");
        actions.className = "inventory-actions";

        const edit = document.createElement("button");
        edit.className = "inventory-button";
        edit.textContent = "Edit";
        edit.type = "button";
        edit.addEventListener("click", () => editInventoryItem(item.id));

        const toggle = document.createElement("button");
        toggle.className = "inventory-button secondary";
        toggle.textContent =
            item.status === "active" ? "Deactivate" : "Activate";
        toggle.type = "button";
        toggle.addEventListener("click", () => toggleInventoryItem(item));

        const remove = document.createElement("button");
        remove.className = "inventory-button danger";
        remove.textContent = "Delete";
        remove.type = "button";
        remove.addEventListener("click", () => deleteInventoryItem(item));

        actions.append(edit, toggle, remove);
        row.appendChild(actions);

        tbody.appendChild(row);
    });
}


// ==========================================
// EDIT ITEM
// ==========================================

function editInventoryItem(itemId) {
    const item = inventoryItems.find(record => record.id === itemId);

    if (!item) return;

    editingItemId = item.id;

    $("item-code").value = item.item_code;
    $("item-name").value = item.item_name;
    $("item-category").value = item.category;
    $("item-description").value = item.description || "";
    $("item-quantity").value = item.quantity;
    $("item-minimum").value = item.minimum_stock;
    $("item-unit").value = item.unit;
    $("item-price").value = item.unit_price;
    $("item-supplier").value = item.supplier_name || "";
    $("item-location").value = item.storage_location || "";

    // Stock quantity must be changed through Stock In / Stock Out.
    $("item-code").disabled = true;
    $("item-quantity").disabled = true;

    $("inventory-form-title").textContent = "Update Inventory Item";
    $("inventory-save-button").textContent = "Update Item";
    $("inventory-cancel-edit").style.display = "inline-block";

    $("inventory-form-title").scrollIntoView({
        behavior: "smooth"
    });
}


// ==========================================
// ACTIVATE / DEACTIVATE
// ==========================================

async function toggleInventoryItem(item) {
    const newStatus =
        item.status === "active" ? "inactive" : "active";

    if (!confirm(`Change item status to ${newStatus}?`)) return;

    try {
        const result = await inventoryRequest(
            `${INVENTORY_API}/${item.id}`,
            {
                method: "PUT",
                body: JSON.stringify({status: newStatus})
            }
        );

        inventoryMessage(result.message);
        await refreshInventory();

    } catch (error) {
        inventoryMessage(error.message, "error");
    }
}


// ==========================================
// DELETE ITEM
// ==========================================

async function deleteInventoryItem(item) {
    if (!confirm(`Delete ${item.item_name}?`)) return;

    try {
        const result = await inventoryRequest(
            `${INVENTORY_API}/${item.id}`,
            {method: "DELETE"}
        );

        inventoryMessage(result.message);
        await refreshInventory();

    } catch (error) {
        inventoryMessage(error.message, "error");
    }
}


// ==========================================
// CATEGORY FILTER
// ==========================================

function populateCategories() {
    const select = $("inventory-category-filter");
    const selected = select.value;

    const categories = [
        ...new Set(
            inventoryItems
                .map(item => item.category)
                .filter(Boolean)
        )
    ].sort();

    select.innerHTML =
        '<option value="">All Categories</option>';

    categories.forEach(category => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category;
        select.appendChild(option);
    });

    select.value = selected;
}


// ==========================================
// MOVEMENT ITEM DROPDOWN
// ==========================================

function populateMovementItems() {
    const select = $("movement-item");
    const selected = select.value;

    select.innerHTML =
        '<option value="">Select Inventory Item</option>';

    inventoryItems
        .filter(item => item.status === "active")
        .forEach(item => {
            const option = document.createElement("option");

            option.value = item.id;
            option.textContent =
                `${item.item_code} - ${item.item_name} ` +
                `(Stock: ${item.quantity} ${item.unit})`;

            select.appendChild(option);
        });

    select.value = selected;
}


// ==========================================
// STOCK IN / STOCK OUT
// ==========================================

$("movement-form").addEventListener("submit", async event => {
    event.preventDefault();

    try {
        const data = {
            item_id: Number($("movement-item").value),
            movement_type: $("movement-type").value,
            quantity: Number($("movement-quantity").value),
            reference: $("movement-reference").value.trim() || null,
            remarks: $("movement-remarks").value.trim() || null
        };

        const result = await inventoryRequest(
            `${INVENTORY_API}/movements`,
            {
                method: "POST",
                body: JSON.stringify(data)
            }
        );

        $("movement-form").reset();

        inventoryMessage(result.message);

        await refreshInventory();

    } catch (error) {
        inventoryMessage(error.message, "error");
    }
});


// ==========================================
// LOW STOCK ALERTS
// ==========================================

async function loadLowStock() {
    const tbody = $("low-stock-table");

    tbody.innerHTML =
        '<tr><td colspan="5">Loading...</td></tr>';

    try {
        const items = await inventoryRequest(
            `${INVENTORY_API}/low-stock`
        );

        tbody.innerHTML = "";

        if (!items.length) {
            tbody.innerHTML =
                '<tr><td colspan="5">No low stock items.</td></tr>';
            return;
        }

        items.forEach(item => {
            const row = document.createElement("tr");

            [
                item.item_code,
                item.item_name,
                item.quantity,
                item.minimum_stock,
                item.unit
            ].forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = String(value ?? "---");
                row.appendChild(cell);
            });

            tbody.appendChild(row);
        });

    } catch (error) {
        tbody.innerHTML =
            `<tr><td colspan="5">${escapeHTML(error.message)}</td></tr>`;
    }
}


// ==========================================
// STOCK MOVEMENT HISTORY
// ==========================================

async function loadMovementHistory() {
    const type = $("movement-filter").value;
    const params = new URLSearchParams();

    if (type) params.set("movement_type", type);

    const tbody = $("movement-history-table");

    tbody.innerHTML =
        '<tr><td colspan="7">Loading movement history...</td></tr>';

    try {
        const records = await inventoryRequest(
            `${INVENTORY_API}/movements/history?${params.toString()}`
        );

        tbody.innerHTML = "";

        if (!records.length) {
            tbody.innerHTML =
                '<tr><td colspan="7">No movement history found.</td></tr>';
            return;
        }

        records.forEach(record => {
            const row = document.createElement("tr");

            const date = record.created_at
                ? new Date(record.created_at).toLocaleString()
                : "---";

            [
                date,
                record.item_code,
                record.item_name,
                record.movement_type === "stock_in"
                    ? "Stock In"
                    : "Stock Out",
                record.quantity,
                record.reference,
                record.remarks
            ].forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = String(value ?? "---");
                row.appendChild(cell);
            });

            tbody.appendChild(row);
        });

    } catch (error) {
        tbody.innerHTML =
            `<tr><td colspan="7">${escapeHTML(error.message)}</td></tr>`;
    }
}


// ==========================================
// INVENTORY SUMMARY
// ==========================================

async function loadInventorySummary() {
    try {
        const summary = await inventoryRequest(
            `${INVENTORY_API}/summary`
        );

        $("total-items").textContent =
            summary.total_items ?? 0;

        $("active-items").textContent =
            summary.active_items ?? 0;

        $("total-quantity").textContent =
            summary.total_quantity ?? 0;

        $("low-stock-items").textContent =
            summary.low_stock_items ?? 0;

        $("stock-value").textContent =
            formatMoney(summary.total_stock_value);

    } catch (error) {
        console.error("Inventory summary:", error);
    }
}


// ==========================================
// REFRESH
// ==========================================

async function refreshInventory() {
    await loadInventory();
    populateCategories();
    await loadLowStock();
    await loadMovementHistory();
    await loadInventorySummary();
}


// ==========================================
// HELPERS
// ==========================================

function formatMoney(value) {
    return "₦" + Number(value || 0).toLocaleString(
        "en-NG",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    );
}


function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}


// ==========================================
// EVENT LISTENERS
// ==========================================

$("inventory-search-button").addEventListener(
    "click",
    loadInventory
);

$("inventory-search").addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        loadInventory();
    }
});

$("inventory-category-filter").addEventListener(
    "change",
    loadInventory
);

$("inventory-status-filter").addEventListener(
    "change",
    loadInventory
);

$("inventory-refresh").addEventListener(
    "click",
    refreshInventory
);

$("movement-refresh").addEventListener(
    "click",
    loadMovementHistory
);

$("movement-filter").addEventListener(
    "change",
    loadMovementHistory
);


// ==========================================
// INITIAL LOAD
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {

    if (!ADMIN_TOKEN) {
        inventoryMessage(
            "Admin session not found. Please log in again.",
            "error"
        );
        return;
    }

    await refreshInventory();

});
