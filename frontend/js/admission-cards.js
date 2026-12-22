const messageBox = document.getElementById("cardMessage");
const generatedCards = document.getElementById("generatedCards");
const printButton = document.getElementById("printCardsBtn");
const generateButton = document.getElementById("generateCardsBtn");
const saleButton = document.getElementById("recordSaleBtn");

function adminToken() {
    return sessionStorage.getItem("aum_admin_token");
}

function showMessage(message, error = false) {
    messageBox.textContent = message;
    messageBox.style.color = error ? "#b00020" : "#006b45";
}

async function apiRequest(url, options = {}) {
    const token = adminToken();

    if (!token) {
        throw new Error("Admin session not found. Please log in again.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.body ? {"Content-Type": "application/json"} : {}),
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Request failed.");
    }

    return data;
}

generateButton.addEventListener("click", async () => {
    const count = Number(document.getElementById("cardCount").value);
    const amount = Number(document.getElementById("cardAmount").value);

    if (!Number.isInteger(count) || count < 1 || count > 500 || !Number.isFinite(amount) || amount <= 0) {
        showMessage("Enter a valid card quantity and price.", true);
        return;
    }

    if (!confirm(`Generate ${count} admission cards at ${amount} each?`)) {
        return;
    }

    generateButton.disabled = true;
    generatedCards.replaceChildren();
    printButton.hidden = true;
    showMessage("Generating admission cards...");

    try {
        const data = await apiRequest("/admission-cards/generate", {
            method: "POST",
            body: JSON.stringify({count, amount})
        });

        const heading = document.createElement("h4");
        heading.textContent = `${data.count} Admission Cards Generated`;
        generatedCards.appendChild(heading);

        (data.cards || []).forEach(card => {
            const row = document.createElement("div");
            row.className = "generated-card";
            row.textContent = `Serial: ${card.serial_number} | PIN: ${card.pin}`;
            generatedCards.appendChild(row);
        });

        const warning = document.createElement("p");
        warning.textContent = data.warning || "Save these PINs securely.";
        generatedCards.appendChild(warning);

        printButton.hidden = false;
        showMessage("Cards generated successfully. Print or securely save the PINs now.");
        await loadCards();
    } catch (error) {
        showMessage(error.message, true);
    } finally {
        generateButton.disabled = false;
    }
});

printButton.addEventListener("click", () => {
    window.print();
});

saleButton.addEventListener("click", async () => {
    const payload = {
        serial_number: document.getElementById("saleSerial").value.trim().toUpperCase(),
        buyer_name: document.getElementById("buyerName").value.trim(),
        buyer_email: document.getElementById("buyerEmail").value.trim() || null,
        buyer_phone: document.getElementById("buyerPhone").value.trim() || null,
        payment_method: document.getElementById("paymentMethod").value
    };

    if (!payload.serial_number || payload.buyer_name.length < 2) {
        showMessage("Enter a valid serial number and buyer name.", true);
        return;
    }

    if (!confirm("Confirm that payment has been received before recording this sale?")) {
        return;
    }

    saleButton.disabled = true;
    showMessage("Recording card sale...");

    try {
        const data = await apiRequest("/admission-cards/sell", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        renderReceipt(data.receipt);
        showMessage("Card sale recorded and receipt generated successfully.");

        document.getElementById("saleSerial").value = "";
        document.getElementById("buyerName").value = "";
        document.getElementById("buyerEmail").value = "";
        document.getElementById("buyerPhone").value = "";

        await loadCards();
    } catch (error) {
        showMessage(error.message, true);
    } finally {
        saleButton.disabled = false;
    }
});

function renderReceipt(receipt) {
    const container = document.getElementById("saleReceipt");
    container.replaceChildren();

    const heading = document.createElement("h4");
    heading.textContent = receipt.college;
    container.appendChild(heading);

    const title = document.createElement("h3");
    title.textContent = "ADMISSION CARD PAYMENT RECEIPT";
    container.appendChild(title);

    const fields = [
        ["Receipt Number", receipt.receipt_number],
        ["Serial Number", receipt.serial_number],
        ["Buyer Name", receipt.buyer_name],
        ["Amount Paid", receipt.amount],
        ["Payment Method", receipt.payment_method],
        ["Payment Status", receipt.payment_status],
        ["Date", receipt.date]
    ];

    fields.forEach(([label, value]) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = `${label}: ${value || "-"}`;
        container.appendChild(paragraph);
    });

    const print = document.createElement("button");
    print.type = "button";
    print.className = "card-button";
    print.textContent = "Print Receipt";
    print.addEventListener("click", () => {
        const original = document.body.innerHTML;
        const receiptHTML = container.innerHTML;
        document.body.innerHTML = `<main style="padding:30px;font-family:Arial">${receiptHTML}</main>`;
        window.print();
        document.body.innerHTML = original;
        window.location.reload();
    });

    container.appendChild(print);
}

async function loadCards() {
    const body = document.getElementById("cardsTableBody");
    body.replaceChildren();

    try {
        const cards = await apiRequest("/admission-cards/");

        if (!cards.length) {
            const row = body.insertRow();
            const cell = row.insertCell();
            cell.colSpan = 7;
            cell.textContent = "No admission cards found.";
            return;
        }

        cards.forEach(card => {
            const row = body.insertRow();
            [
                card.serial_number,
                card.amount,
                card.sale_status,
                card.usage_status,
                card.sold_to_name || "-",
                card.receipt_number || "-",
                card.application_number || "-"
            ].forEach(value => {
                const cell = row.insertCell();
                cell.textContent = value ?? "-";
            });
        });
    } catch (error) {
        const row = body.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 7;
        cell.textContent = error.message;
    }
}

document.getElementById("refreshCardsBtn").addEventListener("click", loadCards);

loadCards();
