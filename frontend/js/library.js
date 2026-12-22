"use strict";

// ==========================================
// AUMCHST LIBRARY MANAGEMENT
// ==========================================

const LIBRARY_API = "/library";
const ADMIN_TOKEN = sessionStorage.getItem("aum_admin_token");

let libraryBooks = [];

function libraryHeaders() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${ADMIN_TOKEN}`
    };
}

async function libraryRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...libraryHeaders(),
            ...(options.headers || {})
        }
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.detail || result.message || "Request failed."
        );
    }

    return result;
}

function showLibraryMessage(elementId, message, success = true) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "#087443" : "#b42318";
}

function escapeLibraryHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function formatLibraryDate(value) {
    if (!value) return "---";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "---";

    return date.toLocaleDateString();
}

// ==========================================
// LOAD LIBRARY SUMMARY
// ==========================================

async function loadLibrarySummary() {
    try {
        const data = await libraryRequest(`${LIBRARY_API}/summary`);

        document.getElementById("total-titles").textContent =
            data.total_book_titles ?? 0;

        document.getElementById("total-copies").textContent =
            data.total_copies ?? 0;

        document.getElementById("available-copies").textContent =
            data.available_copies ?? 0;

        document.getElementById("borrowed-books").textContent =
            data.borrowed_books ?? 0;

        document.getElementById("overdue-books").textContent =
            data.overdue_books ?? 0;

    } catch (error) {
        console.error("Library summary:", error);
    }
}

// ==========================================
// LOAD BOOKS
// ==========================================

async function loadLibraryBooks() {
    const table = document.getElementById("books-table");

    try {
        libraryBooks = await libraryRequest(`${LIBRARY_API}/books`);

        displayLibraryBooks(libraryBooks);
        populateIssueBooks();

    } catch (error) {
        table.innerHTML = `
            <tr>
                <td colspan="7">${escapeLibraryHTML(error.message)}</td>
            </tr>
        `;
    }
}

function displayLibraryBooks(books) {
    const table = document.getElementById("books-table");

    if (!books.length) {
        table.innerHTML = `
            <tr><td colspan="7">No books registered yet.</td></tr>
        `;
        return;
    }

    table.innerHTML = books.map(book => `
        <tr>
            <td>${escapeLibraryHTML(book.title)}</td>
            <td>${escapeLibraryHTML(book.author)}</td>
            <td>${escapeLibraryHTML(book.category)}</td>
            <td>${book.total_copies}</td>
            <td>${book.available_copies}</td>
            <td>${escapeLibraryHTML(book.shelf_location || "---")}</td>
            <td>
                <div class="library-actions">
                    <button class="library-btn"
                        onclick="editLibraryBook(${book.id})">
                        Edit
                    </button>

                    <button class="library-btn danger"
                        onclick="deleteLibraryBook(${book.id})">
                        Delete
                    </button>
                </div>
            </td>
        </tr>
    `).join("");
}

// ==========================================
// REGISTER BOOK
// ==========================================

document.getElementById("book-form").addEventListener(
    "submit",
    async function (event) {
        event.preventDefault();

        const form = new FormData(this);

        const data = {
            title: form.get("title").trim(),
            author: form.get("author").trim(),
            isbn: form.get("isbn").trim() || null,
            category: form.get("category").trim(),
            publisher: form.get("publisher").trim() || null,
            publication_year: form.get("publication_year")
                ? Number(form.get("publication_year"))
                : null,
            total_copies: Number(form.get("total_copies")),
            shelf_location: form.get("shelf_location").trim() || null
        };

        try {
            const result = await libraryRequest(
                `${LIBRARY_API}/books`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );

            showLibraryMessage(
                "book-message",
                result.message || "Book registered successfully."
            );

            this.reset();
            this.elements.total_copies.value = 1;

            await refreshLibrary();

        } catch (error) {
            showLibraryMessage("book-message", error.message, false);
        }
    }
);

// ==========================================
// EDIT BOOK
// ==========================================

async function editLibraryBook(bookId) {
    const book = libraryBooks.find(item => item.id === bookId);

    if (!book) return;

    const title = prompt("Book title:", book.title);
    if (title === null) return;

    const author = prompt("Author:", book.author);
    if (author === null) return;

    const category = prompt("Category:", book.category);
    if (category === null) return;

    const totalCopies = prompt(
        "Total copies:",
        book.total_copies
    );

    if (totalCopies === null) return;

    const copies = Number(totalCopies);

    if (!Number.isInteger(copies) || copies < 1) {
        alert("Enter a valid total number of copies.");
        return;
    }

    const data = {
        title: title.trim(),
        author: author.trim(),
        category: category.trim(),
        total_copies: copies
    };

    try {
        const result = await libraryRequest(
            `${LIBRARY_API}/books/${bookId}`,
            {
                method: "PUT",
                body: JSON.stringify(data)
            }
        );

        alert(result.message || "Book updated successfully.");

        await refreshLibrary();

    } catch (error) {
        alert(error.message);
    }
}

// ==========================================
// DELETE BOOK
// ==========================================

async function deleteLibraryBook(bookId) {
    const confirmed = confirm(
        "Are you sure you want to delete this book?"
    );

    if (!confirmed) return;

    try {
        const result = await libraryRequest(
            `${LIBRARY_API}/books/${bookId}`,
            { method: "DELETE" }
        );

        alert(result.message || "Book deleted successfully.");

        await refreshLibrary();

    } catch (error) {
        alert(error.message);
    }
}

// ==========================================
// SEARCH BOOKS
// ==========================================

document.getElementById("book-search").addEventListener(
    "input",
    function () {
        const search = this.value.toLowerCase().trim();

        const filtered = libraryBooks.filter(book => {
            return [
                book.title,
                book.author,
                book.category,
                book.isbn,
                book.shelf_location
            ].some(value =>
                String(value || "").toLowerCase().includes(search)
            );
        });

        displayLibraryBooks(filtered);
    }
);

// ==========================================
// LOAD STUDENTS
// ==========================================

async function loadLibraryStudents() {
    const select = document.getElementById("issue-student");

    try {
        const students = await libraryRequest(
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
        console.error("Unable to load students:", error);
        select.innerHTML = `
            <option value="">Unable to load students</option>
        `;
    }
}

// ==========================================
// POPULATE BOOK SELECT
// ==========================================

function populateIssueBooks() {
    const select = document.getElementById("issue-book");

    select.innerHTML = `
        <option value="">Select Book</option>
    `;

    libraryBooks
        .filter(book => book.available_copies > 0)
        .forEach(book => {
            const option = document.createElement("option");

            option.value = book.id;
            option.textContent =
                `${book.title} (${book.available_copies} available)`;

            select.appendChild(option);
        });
}

// ==========================================
// ISSUE BOOK
// ==========================================

document.getElementById("issue-form").addEventListener(
    "submit",
    async function (event) {
        event.preventDefault();

        const form = new FormData(this);
        const dueDate = form.get("due_date");

        if (!dueDate) {
            showLibraryMessage(
                "issue-message",
                "Please select a due date.",
                false
            );
            return;
        }

        const data = {
            book_id: Number(form.get("book_id")),
            student_id: Number(form.get("student_id")),
            due_date: `${dueDate}T23:59:59`
        };

        try {
            const result = await libraryRequest(
                `${LIBRARY_API}/loans`,
                {
                    method: "POST",
                    body: JSON.stringify(data)
                }
            );

            showLibraryMessage(
                "issue-message",
                result.message || "Book issued successfully."
            );

            this.reset();

            await refreshLibrary();

        } catch (error) {
            showLibraryMessage(
                "issue-message",
                error.message,
                false
            );
        }
    }
);

// ==========================================
// LOAD LOAN RECORDS
// ==========================================

async function loadLibraryLoans() {
    const table = document.getElementById("loans-table");

    const status = document.getElementById("loan-filter").value;

    let url = `${LIBRARY_API}/loans`;

    if (status) {
        url += `?status=${encodeURIComponent(status)}`;
    }

    try {
        const loans = await libraryRequest(url);

        displayLibraryLoans(loans);

    } catch (error) {
        table.innerHTML = `
            <tr>
                <td colspan="7">${escapeLibraryHTML(error.message)}</td>
            </tr>
        `;
    }
}

function displayLibraryLoans(loans) {
    const table = document.getElementById("loans-table");

    if (!loans.length) {
        table.innerHTML = `
            <tr><td colspan="7">No loan records found.</td></tr>
        `;
        return;
    }

    table.innerHTML = loans.map(loan => `
        <tr>
            <td>${escapeLibraryHTML(loan.book_title)}</td>
            <td>${escapeLibraryHTML(loan.student_name)}</td>
            <td>${escapeLibraryHTML(loan.registration_number || "---")}</td>
            <td>${formatLibraryDate(loan.issue_date)}</td>
            <td>${formatLibraryDate(loan.due_date)}</td>
            <td>${escapeLibraryHTML(loan.status)}</td>
            <td>
                ${
                    loan.status === "borrowed"
                    ? `<button class="library-btn"
                        onclick="returnLibraryBook(${loan.id})">
                        Receive Book
                       </button>`
                    : `Returned: ${formatLibraryDate(loan.return_date)}`
                }
            </td>
        </tr>
    `).join("");
}

// ==========================================
// RETURN BOOK
// ==========================================

async function returnLibraryBook(loanId) {
    const confirmed = confirm(
        "Confirm that this book has been returned?"
    );

    if (!confirmed) return;

    try {
        const result = await libraryRequest(
            `${LIBRARY_API}/loans/${loanId}/return`,
            { method: "POST" }
        );

        alert(result.message || "Book returned successfully.");

        await refreshLibrary();

    } catch (error) {
        alert(error.message);
    }
}

// ==========================================
// FILTER LOANS
// ==========================================

document.getElementById("loan-filter").addEventListener(
    "change",
    loadLibraryLoans
);

// ==========================================
// REFRESH LIBRARY DATA
// ==========================================

async function refreshLibrary() {
    await Promise.all([
        loadLibrarySummary(),
        loadLibraryBooks(),
        loadLibraryLoans()
    ]);
}

// ==========================================
// INITIALIZE LIBRARY
// ==========================================

document.addEventListener("DOMContentLoaded", async function () {
    if (!ADMIN_TOKEN) {
        alert("Please login as administrator first.");

        window.location.href = "/admin-panel";
        return;
    }

    await Promise.all([
        refreshLibrary(),
        loadLibraryStudents()
    ]);
});
