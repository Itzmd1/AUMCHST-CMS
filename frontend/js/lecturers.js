const API = "/lecturers";
const token = sessionStorage.getItem("aum_admin_token");

const form = document.getElementById("lecturer-form");
const table = document.getElementById("lecturers-table");
const message = document.getElementById("lecturer-message");

const departmentSelect = document.getElementById("department_id");
const searchInput = document.getElementById("lecturer-search");

let lecturers = [];
let departments = [];
let editingId = null;

function headers() {
    return {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
    };
}

function showMessage(text, success = false) {
    message.textContent = text;
    message.style.color = success ? "green" : "red";
}

async function loadDepartments() {
    try {
        const response = await fetch("/departments/");
        if (!response.ok) throw new Error();

        departments = await response.json();

        departmentSelect.innerHTML =
            '<option value="">Select Department</option>';

        departments.forEach(department => {
            const option = document.createElement("option");
            option.value = department.id;
            option.textContent = department.name;
            departmentSelect.appendChild(option);
        });

    } catch (error) {
        showMessage("Could not load departments.");
    }
}

async function loadLecturers() {
    try {
        const response = await fetch(`${API}/`, {
            headers: headers()
        });

        if (!response.ok) {
            throw new Error("Could not load lecturers");
        }

        lecturers = await response.json();

        updateStatistics();
        renderLecturers(lecturers);

    } catch (error) {
        showMessage(error.message);
    }
}

function updateStatistics() {
    document.getElementById("total-lecturers").textContent =
        lecturers.length;

    document.getElementById("active-lecturers").textContent =
        lecturers.filter(l => l.is_active).length;

    document.getElementById("inactive-lecturers").textContent =
        lecturers.filter(l => !l.is_active).length;
}

function renderLecturers(data) {
    table.innerHTML = "";

    if (!data.length) {
        table.innerHTML =
            '<tr><td colspan="8">No lecturers found.</td></tr>';
        return;
    }

    data.forEach(lecturer => {
        const department = departments.find(
            d => d.id === lecturer.department_id
        );

        const row = document.createElement("tr");

        const values = [
            lecturer.lecturer_id,
            lecturer.full_name,
            lecturer.email,
            lecturer.phone,
            department ? department.name : lecturer.department_id,
            lecturer.qualification,
            lecturer.is_active ? "Active" : "Inactive"
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        const actions = document.createElement("td");

        const viewButton = document.createElement("button");
        viewButton.textContent = "View";
        viewButton.onclick = () => viewLecturer(lecturer);

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.onclick = () => editLecturer(lecturer);

        const statusButton = document.createElement("button");
        statusButton.textContent =
            lecturer.is_active ? "Deactivate" : "Activate";

        statusButton.onclick = () => changeStatus(lecturer);

        actions.append(viewButton, editButton, statusButton);
        row.appendChild(actions);

        table.appendChild(row);
    });
}

function viewLecturer(lecturer) {
    const department = departments.find(
        d => d.id === lecturer.department_id
    );

    alert(
        "Lecturer Details\n\n" +
        "Lecturer ID: " + lecturer.lecturer_id + "\n" +
        "Name: " + lecturer.full_name + "\n" +
        "Email: " + lecturer.email + "\n" +
        "Phone: " + lecturer.phone + "\n" +
        "Qualification: " + lecturer.qualification + "\n" +
        "Department: " + (department ? department.name : "Unknown") + "\n" +
        "Specialization: " + lecturer.specialization + "\n" +
        "Status: " + (lecturer.is_active ? "Active" : "Inactive")
    );
}

function editLecturer(lecturer) {
    editingId = lecturer.lecturer_id;

    document.getElementById("full_name").value = lecturer.full_name;
    document.getElementById("email").value = lecturer.email;
    document.getElementById("phone").value = lecturer.phone;
    document.getElementById("qualification").value = lecturer.qualification;
    document.getElementById("department_id").value = lecturer.department_id;
    document.getElementById("specialization").value = lecturer.specialization;

    document.getElementById("password").required = false;
    document.getElementById("password").value = "";

    document.getElementById("form-title").textContent =
        "Edit Lecturer";

    document.getElementById("save-button").textContent =
        "Update Lecturer";

    document.getElementById("cancel-edit").style.display =
        "inline-block";

    window.scrollTo(0, 0);
}

form.addEventListener("submit", async function(event) {
    event.preventDefault();

    const data = {
        full_name: document.getElementById("full_name").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: document.getElementById("phone").value.trim(),
        qualification: document.getElementById("qualification").value.trim(),
        department_id: Number(departmentSelect.value),
        specialization: document.getElementById("specialization").value.trim()
    };

    const password = document.getElementById("password").value;

    let url = `${API}/register`;
    let method = "POST";

    if (editingId) {
        url = `${API}/${editingId}`;
        method = "PUT";
    } else {
        data.password = password;
    }

    try {
        const response = await fetch(url, {
            method: method,
            headers: headers(),
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Operation failed");
        }

        showMessage(
            editingId ? "Lecturer updated successfully." :
            "Lecturer registered successfully.",
            true
        );

        resetForm();
        await loadLecturers();

    } catch (error) {
        showMessage(error.message);
    }
});

async function changeStatus(lecturer) {
    const newStatus = !lecturer.is_active;

    if (!confirm("Are you sure you want to change this lecturer's status?")) {
        return;
    }

    try {
        const response = await fetch(
            `${API}/${lecturer.lecturer_id}/status?is_active=${newStatus}`,
            {
                method: "PATCH",
                headers: headers()
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Status update failed");
        }

        showMessage("Lecturer status updated.", true);
        await loadLecturers();

    } catch (error) {
        showMessage(error.message);
    }
}

function resetForm() {
    form.reset();
    editingId = null;

    document.getElementById("form-title").textContent =
        "Register New Lecturer";

    document.getElementById("save-button").textContent =
        "Register Lecturer";

    document.getElementById("password").required = true;
    document.getElementById("cancel-edit").style.display = "none";
}

document.getElementById("cancel-edit").addEventListener(
    "click", resetForm
);

searchInput.addEventListener("input", function() {
    const query = this.value.toLowerCase();

    const filtered = lecturers.filter(l =>
        l.full_name.toLowerCase().includes(query) ||
        l.email.toLowerCase().includes(query) ||
        l.lecturer_id.toLowerCase().includes(query)
    );

    renderLecturers(filtered);
});

document.getElementById("refresh-lecturers").addEventListener(
    "click", loadLecturers
);

if (!token) {
    showMessage("Admin login required. Please login again.");
} else {
    loadDepartments().then(loadLecturers);
}
