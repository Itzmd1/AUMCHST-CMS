

const API = "/student-portal";

const REGISTRATION_API =
    "/student-course-registration";

const loginSection =
    document.getElementById("login-section");

const dashboard =
    document.getElementById("dashboard");

const loginForm =
    document.getElementById("login-form");

const loginMessage =
    document.getElementById("login-message");

const loginButton =
    document.getElementById("login-button");

const logoutButton =
    document.getElementById("logout-button");


// =====================================
// DISPLAY STUDENT INFORMATION
// =====================================

function displayStudent(student) {
    sessionStorage.setItem("aum_student_id", student.student_id);
    document.dispatchEvent(
        new CustomEvent("student-profile-loaded", {
            detail: student
        })
    );

    document.getElementById("student-name").textContent =
        student.full_name || "Student";

    document.getElementById("full-name").textContent =
        student.full_name || "---";

    document.getElementById("reg-number").textContent =
        student.registration_number || "---";

    document.getElementById("email").textContent =
        student.email || "---";

    document.getElementById("phone").textContent =
        student.phone || "---";

    document.getElementById("course").textContent =
        student.course || "---";

    loginSection.style.display = "none";

    dashboard.style.display = "block";

    loadAvailableCourses();

    loadMyCourses();
}


// =====================================
// LOAD STUDENT PROFILE
// =====================================

async function loadStudentProfile(token) {

    const response = await fetch(API + "/me", {

        method: "GET",

        headers: {
            "Authorization": "Bearer " + token
        }

    });

    if (!response.ok) {

        throw new Error(
            "Session expired. Please login again."
        );

    }

    const student = await response.json();

    displayStudent(student);

}


// =====================================
// STUDENT LOGIN
// =====================================

loginForm.addEventListener(
    "submit",
    async function(event) {

    event.preventDefault();

    loginMessage.textContent = "";

    loginMessage.className = "message";

    loginButton.disabled = true;

    loginButton.textContent = "Please wait...";

    const registrationNumber =
        document.getElementById(
            "registration-number"
        ).value.trim();

    const password =
        document.getElementById("password").value;

    try {

        const response = await fetch(
            API + "/login",
            {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({

                    registration_number:
                        registrationNumber,

                    password: password

                })

            }
        );

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.detail ||
                "Login failed. Check your details."
            );

        }

        sessionStorage.setItem(
            "aum_student_token",
            data.access_token
        );

        await loadStudentProfile(data.access_token);

    } catch (error) {

        loginMessage.textContent = error.message;

        loginMessage.className =
            "message error";

    } finally {

        loginButton.disabled = false;

        loginButton.textContent =
            "Login to Student Portal";

    }

});


// =====================================
// LOAD AVAILABLE COURSES
// =====================================

async function loadAvailableCourses() {

    const token =
        sessionStorage.getItem("aum_student_token");

    const select =
        document.getElementById("available-courses");

    select.innerHTML =
        '<option value="">Loading courses...</option>';

    try {

        const response = await fetch(
            REGISTRATION_API + "/available-courses",
            {

                headers: {
                    "Authorization": "Bearer " + token
                }

            }
        );

        if (!response.ok) {

            throw new Error("Unable to load courses");

        }

        const courses = await response.json();

        select.innerHTML =
            '<option value="">Select a Course</option>';

        if (courses.length === 0) {

            select.innerHTML =
                '<option value="">No courses available</option>';

            return;

        }

        courses.forEach(course => {

            const option =
                document.createElement("option");

            option.value = course.id;

            option.textContent =
                course.course_code +
                " - " +
                course.course_name;

            select.appendChild(option);

        });

    } catch (error) {

        select.innerHTML =
            '<option value="">Unable to load courses</option>';

        console.error(error);

    }

}


// =====================================
// LOAD MY REGISTERED COURSES
// =====================================

async function loadMyCourses() {

    const token =
        sessionStorage.getItem("aum_student_token");

    const container =
        document.getElementById(
            "my-registered-courses"
        );

    container.innerHTML =
        "<p>Loading registered courses...</p>";

    try {

        const response = await fetch(
            REGISTRATION_API + "/my-courses",
            {

                headers: {
                    "Authorization": "Bearer " + token
                }

            }
        );

        if (!response.ok) {

            throw new Error(
                "Unable to load registered courses"
            );

        }

        const courses = await response.json();

        container.innerHTML = "";

        if (courses.length === 0) {

            container.textContent =
                "You have not registered any courses yet.";

            return;

        }

        courses.forEach(course => {

            const card =
                document.createElement("div");

            card.className = "card";

            const title =
                document.createElement("h3");

            title.textContent =
                course.course_code +
                " - " +
                course.course_name;

            const session =
                document.createElement("p");

            session.textContent =
                "Session: " +
                course.academic_session;

            const semester =
                document.createElement("p");

            semester.textContent =
                "Semester: " +
                course.semester;

            const status =
                document.createElement("p");

            status.textContent =
                "Status: " +
                course.status;

            card.append(
                title,
                session,
                semester,
                status
            );

            container.appendChild(card);

        });

    } catch (error) {

        container.textContent = error.message;

    }

}


// =====================================
// REGISTER COURSE
// =====================================

document.getElementById(
    "register-course-button"
).addEventListener("click", async function() {

    const token =
        sessionStorage.getItem("aum_student_token");

    const courseId =
        document.getElementById(
            "available-courses"
        ).value;

    const academicSession =
        document.getElementById(
            "academic-session"
        ).value;

    const semester =
        document.getElementById(
            "semester"
        ).value;

    const message =
        document.getElementById(
            "registration-message"
        );

    if (!courseId || !academicSession || !semester) {

        message.textContent =
            "Please select course, academic session and semester.";

        message.className = "message error";

        return;

    }

    this.disabled = true;

    this.textContent = "Registering...";

    message.textContent = "";

    try {

        const response = await fetch(
            REGISTRATION_API + "/register",
            {

                method: "POST",

                headers: {

                    "Content-Type": "application/json",

                    "Authorization": "Bearer " + token

                },

                body: JSON.stringify({

                    course_id: Number(courseId),

                    academic_session: academicSession,

                    semester: semester

                })

            }
        );

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.detail || "Registration failed"
            );

        }

        message.textContent = data.message;

        message.className = "message success";

        await loadMyCourses();

    } catch (error) {

        message.textContent = error.message;

        message.className = "message error";

    } finally {

        this.disabled = false;

        this.textContent = "Register Course";

    }

});


// =====================================
// LOGOUT
// =====================================

logoutButton.addEventListener("click", function() {

    sessionStorage.removeItem("aum_student_token");

    dashboard.style.display = "none";

    loginSection.style.display = "block";

    loginForm.reset();

    loginMessage.textContent =
        "You have logged out successfully.";

    loginMessage.className =
        "message success";

    document.getElementById(
        "my-registered-courses"
    ).innerHTML = "";

});


// =====================================
// RESTORE EXISTING STUDENT SESSION
// =====================================

async function checkStudentSession() {

    const token =
        sessionStorage.getItem("aum_student_token");

    if (!token) {
        return;
    }

    try {

        await loadStudentProfile(token);

    } catch (error) {

        sessionStorage.removeItem("aum_student_token");

        loginSection.style.display = "block";

        dashboard.style.display = "none";

        loginMessage.textContent =
            "Your session has expired. Please login again.";

        loginMessage.className =
            "message error";

    }

}

checkStudentSession();

// =====================================
// STUDENT FEE DASHBOARD
// =====================================

const feeSession = document.getElementById("fee-academic-session");
const loadFeesButton = document.getElementById("load-student-fees");
const feeMessage = document.getElementById("fee-message");

function formatFeeAmount(amount) {
    return "₦" + Number(amount || 0).toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

async function loadStudentFees() {

    const token = sessionStorage.getItem("aum_student_token");
    const session = feeSession.value;

    feeMessage.textContent = "Loading fee information...";

    try {
        const response = await fetch(
            `/fees/student/my-summary?academic_session=${encodeURIComponent(session)}`,
            {
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to load fee information.");
        }

        document.getElementById("total-school-fees").textContent =
            formatFeeAmount(data.total_fees);

        document.getElementById("total-fees-paid").textContent =
            formatFeeAmount(data.total_paid);

        document.getElementById("outstanding-balance").textContent =
            formatFeeAmount(data.balance);

        const feeBody = document.getElementById("fee-breakdown");

        feeBody.replaceChildren();

        if (!data.fee_items || data.fee_items.length === 0) {
            feeBody.innerHTML =
                '<tr><td colspan="3">No fees found for this session.</td></tr>';
        } else {
            data.fee_items.forEach(fee => {
                const row = document.createElement("tr");

                [fee.fee_name, formatFeeAmount(fee.amount), fee.academic_session]
                    .forEach(value => {
                        const cell = document.createElement("td");
                        cell.textContent = value || "---";
                        row.appendChild(cell);
                    });

                feeBody.appendChild(row);
            });
        }

        const paymentBody =
            document.getElementById("student-payment-history");

        paymentBody.replaceChildren();

        if (!data.payments || data.payments.length === 0) {
            paymentBody.innerHTML =
                '<tr><td colspan="5">No payment history found.</td></tr>';
        } else {
            data.payments.forEach(payment => {
                const row = document.createElement("tr");

                const values = [
                    payment.payment_reference,
                    payment.payment_type,
                    formatFeeAmount(payment.amount),
                    payment.payment_status
                ];

                values.forEach(value => {
                    const cell = document.createElement("td");
                    cell.textContent = value || "---";
                    row.appendChild(cell);
                });

                const receiptCell = document.createElement("td");

                if (payment.payment_status === "verified") {
                    const button = document.createElement("button");
                    button.textContent = "Print Receipt";

                    button.addEventListener("click", () => {
                        printStudentReceipt(payment.payment_reference);
                    });

                    receiptCell.appendChild(button);
                } else {
                    receiptCell.textContent = "Not Available";
                }

                row.appendChild(receiptCell);
                paymentBody.appendChild(row);
            });
        }

        feeMessage.textContent = "Fee information loaded successfully.";

    } catch (error) {
        feeMessage.textContent = error.message;
    }
}


// =====================================
// PRINT STUDENT PAYMENT RECEIPT
// =====================================

async function printStudentReceipt(reference) {

    const token = sessionStorage.getItem("aum_student_token");

    try {
        const response = await fetch(
            `/fees/student/payment/receipt/${encodeURIComponent(reference)}`,
            {
                headers: {
                    "Authorization": "Bearer " + token
                }
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to load receipt.");
        }

        const receiptWindow = window.open("", "_blank");

        if (!receiptWindow) {
            throw new Error("Please allow pop-ups to print your receipt.");
        }

        receiptWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Payment Receipt</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        padding: 30px;
                        color: #222;
                    }
                    .receipt {
                        max-width: 650px;
                        margin: auto;
                        border: 2px solid #087443;
                        padding: 25px;
                    }
                    h2, h3 { text-align: center; }
                    .motto { text-align: center; }
                    .line {
                        border-bottom: 1px solid #ddd;
                        padding: 10px 0;
                    }
                    strong { display: inline-block; width: 190px; }
                    .status { color: green; font-weight: bold; }
                </style>
            </head>
            <body>
                <div class="receipt">
                    <h2>${data.college}</h2>
                    <p class="motto">${data.motto}</p>
                    <h3>${data.receipt_title}</h3>

                    <div class="line"><strong>Student Name:</strong> ${data.student_name}</div>
                    <div class="line"><strong>Registration Number:</strong> ${data.registration_number}</div>
                    <div class="line"><strong>Course:</strong> ${data.course}</div>
                    <div class="line"><strong>Payment Reference:</strong> ${data.payment_reference}</div>
                    <div class="line"><strong>Payment Type:</strong> ${data.payment_type}</div>
                    <div class="line"><strong>Amount:</strong> ${formatFeeAmount(data.amount)}</div>
                    <div class="line"><strong>Payment Method:</strong> ${data.payment_method}</div>
                    <div class="line"><strong>Academic Session:</strong> ${data.academic_session}</div>
                    <div class="line"><strong>Semester:</strong> ${data.semester || "---"}</div>
                    <div class="line"><strong>Payment Status:</strong> <span class="status">${data.payment_status}</span></div>

                    <p style="text-align:center;margin-top:30px;">
                        Thank you. Keep this receipt for your records.
                    </p>
                </div>
                <script>
                    window.onload = function() { window.print(); };
                <\/script>
            </body>
            </html>
        `);

        receiptWindow.document.close();

    } catch (error) {
        alert(error.message);
    }
}

loadFeesButton.addEventListener("click", loadStudentFees);
// =====================================
// STUDENT PASSWORD RESET
// =====================================

const showForgotPasswordButton =
    document.getElementById("show-forgot-password");

const forgotPasswordSection =
    document.getElementById("forgot-password-section");

const forgotPasswordForm =
    document.getElementById("forgot-password-form");

const resetPasswordForm =
    document.getElementById("reset-password-form");

const backToLoginButton =
    document.getElementById("back-to-login");

const passwordResetMessage =
    document.getElementById("password-reset-message");

showForgotPasswordButton.addEventListener("click", function () {
    loginForm.style.display = "none";
    showForgotPasswordButton.parentElement.style.display = "none";
    forgotPasswordSection.style.display = "block";
    passwordResetMessage.textContent = "";
    passwordResetMessage.className = "message";
});

backToLoginButton.addEventListener("click", function () {
    forgotPasswordSection.style.display = "none";
    loginForm.style.display = "block";
    showForgotPasswordButton.parentElement.style.display = "block";
    resetPasswordForm.style.display = "none";
    forgotPasswordForm.reset();
    resetPasswordForm.reset();
    passwordResetMessage.textContent = "";
    passwordResetMessage.className = "message";
});

forgotPasswordForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const button = document.getElementById("request-otp-button");
    const registrationNumber =
        document.getElementById("forgot-registration-number").value.trim();

    button.disabled = true;
    button.textContent = "Requesting OTP...";
    passwordResetMessage.textContent = "";
    passwordResetMessage.className = "message";

    try {
        const response = await fetch(API + "/forgot-password", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                registration_number: registrationNumber
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Unable to process the password reset request."
            );
        }

        document.getElementById("reset-registration-number").value =
            registrationNumber;

        resetPasswordForm.style.display = "block";

        passwordResetMessage.textContent =
            data.message ||
            "If the account exists, a verification code will be sent to its registered email address.";

        passwordResetMessage.className = "message success";

    } catch (error) {
        passwordResetMessage.textContent = error.message;
        passwordResetMessage.className = "message error";
    } finally {
        button.disabled = false;
        button.textContent = "Request OTP";
    }
});

resetPasswordForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const button = document.getElementById("reset-password-button");
    const registrationNumber =
        document.getElementById("reset-registration-number").value.trim();

    const otp = document.getElementById("reset-otp").value.trim();
    const newPassword =
        document.getElementById("new-student-password").value;

    const confirmPassword =
        document.getElementById("confirm-student-password").value;

    passwordResetMessage.textContent = "";
    passwordResetMessage.className = "message";

    if (newPassword !== confirmPassword) {
        passwordResetMessage.textContent = "Passwords do not match.";
        passwordResetMessage.className = "message error";
        return;
    }

    button.disabled = true;
    button.textContent = "Resetting Password...";

    try {
        const response = await fetch(API + "/reset-password", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                registration_number: registrationNumber,
                otp: otp,
                new_password: newPassword
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Password reset failed. Check your code and try again."
            );
        }

        passwordResetMessage.textContent =
            data.message || "Password reset successfully. You can now log in.";

        passwordResetMessage.className = "message success";

        resetPasswordForm.reset();
        resetPasswordForm.style.display = "none";
        forgotPasswordForm.reset();

    } catch (error) {
        passwordResetMessage.textContent = error.message;
        passwordResetMessage.className = "message error";
    } finally {
        button.disabled = false;
        button.textContent = "Reset Password";
    }
});
