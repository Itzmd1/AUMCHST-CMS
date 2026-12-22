const configMessage = document.getElementById("configMessage");  const saveButton = document.getElementById("saveConfiguration");

const settingGroups = {
    college: [
        "college_name",
        "motto",
        "tagline",
        "college_address",
        "college_email"
    ],
    academic: [
        "academic_session",
        "semester"
    ],
    admissions: [
        "admission_status",
        "admission_card_price"
    ]
};                                                               
const settingLabels = {
    college_name: "College Name",
    motto: "College Motto",
    tagline: "College Tagline",
    college_address: "College Address",
    college_email: "College Email",
    academic_session: "Academic Session",
    semester: "Current Semester",
    admission_status: "Admission Status",
    admission_card_price: "Admission Card Price"
};

let configuration = [];

function getAdminToken() {
    return sessionStorage.getItem("aum_admin_token");
}

function showMessage(message, isError = false) {
    configMessage.textContent = message;
    configMessage.style.color = isError ? "#b00020" : "#006b45";
}

function createSettingField(setting) {
    const wrapper = document.createElement("div");
    wrapper.className = "config-field";

    const label = document.createElement("label");
    label.textContent = settingLabels[setting.setting_key] || setting.setting_key;
    label.htmlFor = `setting-${setting.setting_key}`;

    let field;

    if (setting.setting_key === "admission_status") {
        field = document.createElement("select");

        ["open", "closed"].forEach(value => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = value === "open" ? "Open" : "Closed";
            field.appendChild(option);
        });
    } else {
        field = document.createElement("input");
        field.type = setting.setting_key === "college_email" ? "email" : "text";
    }

    field.id = `setting-${setting.setting_key}`;
    field.dataset.settingKey = setting.setting_key;
    field.value = setting.setting_value ?? "";
    field.maxLength = 2000;

    wrapper.appendChild(label);
    wrapper.appendChild(field);

    return wrapper;
}

function renderSettings() {
    Object.entries(settingGroups).forEach(([group, keys]) => {
        const container = document.getElementById(
            group === "college" ? "collegeSettings" :
            group === "academic" ? "academicSettings" :
            "admissionSettings"
        );

        container.replaceChildren();

        keys.forEach(key => {
            const setting = configuration.find(
                item => item.setting_key === key
            );

            if (setting) {
                container.appendChild(createSettingField(setting));
            }
        });
    });
}

async function loadConfiguration() {
    const token = getAdminToken();

    if (!token) {
        showMessage("Admin session not found. Please log in again.", true);
        return;
    }

    try {
        const response = await fetch("/configuration/", {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (response.status === 401 || response.status === 403) {
            showMessage("Admin session expired. Please log in again.", true);
            return;
        }

        if (!response.ok) {
            throw new Error("Unable to load configuration.");
        }

        const data = await response.json();
        configuration = data.settings || [];
        renderSettings();
        showMessage("Configuration loaded successfully.");
    } catch (error) {
        showMessage(error.message, true);
    }
}

async function saveConfiguration() {
    const token = getAdminToken();

    if (!token) {
        showMessage("Admin session not found. Please log in again.", true);
        return;
    }

    const fields = document.querySelectorAll("[data-setting-key]");
    saveButton.disabled = true;
    showMessage("Saving configuration...");

    try {
        for (const field of fields) {
            const key = field.dataset.settingKey;

            const response = await fetch(
                `/configuration/${encodeURIComponent(key)}`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        setting_value: field.value.trim()
                    })
                }
            );

            if (!response.ok) {
                const result = await response.json().catch(() => ({}));
                throw new Error(result.detail || `Unable to save ${key}.`);
            }
        }

        showMessage("All configuration settings saved successfully.");
        await loadConfiguration();
    } catch (error) {
        showMessage(error.message, true);
    } finally {
        saveButton.disabled = false;
    }
}

saveButton.addEventListener("click", saveConfiguration);

loadConfiguration();
