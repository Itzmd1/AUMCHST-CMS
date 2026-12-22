const API_BASE = window.location.origin;

const loginForm = document.getElementById("admin-login-form");
const loginSection = document.getElementById("login-section");
const dashboardSection = document.getElementById("dashboard-section");
const loginMessage = document.getElementById("login-message");
const welcomeMessage = document.getElementById("welcome-message");
const loginButton = document.getElementById("login-button");

function showLogin(message = "") {
    dashboardSection.hidden = true;
    loginSection.hidden = false;
    loginMessage.textContent = message;
}

function showDashboard(data) {
    loginSection.hidden = true;
    dashboardSection.hidden = false;
    welcomeMessage.textContent =
        `${data.message} — ${data.college}`;
}

async function verifyAdmin(token) {
    const response = await fetch(`${API_BASE}/admin/dashboard`, {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    });

    if (!response.ok) {
        throw new Error("Admin session is invalid or expired.");
    }

    return await response.json();
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(loginForm);

    const credentials = {
        username: formData.get("username").trim(),
        password: formData.get("password")
    };

    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";
    loginMessage.textContent = "";

    try {
        const response = await fetch(`${API_BASE}/admin/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(credentials)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Login failed.");
        }

        const token = result.access_token;
        const dashboard = await verifyAdmin(token);

        sessionStorage.setItem("aum_admin_token", token);
        showDashboard(dashboard);
        loginForm.reset();

    } catch (error) {
        sessionStorage.removeItem("aum_admin_token");
        showLogin(error.message);

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Login to Dashboard";
    }
});

document.getElementById("logout-button").addEventListener("click", () => {
    sessionStorage.removeItem("aum_admin_token");
    showLogin("You have logged out successfully.");
});

async function checkExistingSession() {
    const token = sessionStorage.getItem("aum_admin_token");

    if (!token) return;

    try {
        const dashboard = await verifyAdmin(token);
        showDashboard(dashboard);
    } catch (error) {
        sessionStorage.removeItem("aum_admin_token");
        showLogin("Your session has expired. Please log in again.");
    }
}

checkExistingSession();
