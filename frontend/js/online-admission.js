document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("admissionForm");
    const cardSection = document.getElementById("cardVerificationSection");
    const cardSerialInput = document.getElementById("cardSerialNumber");
    const cardPinInput = document.getElementById("cardPin");
    const verifyCardBtn = document.getElementById("verifyCardBtn");
    const cardMessage = document.getElementById("cardVerificationMessage");
    const verifiedCardSerial = document.getElementById("verifiedCardSerial");
    const verifiedCardPin = document.getElementById("verifiedCardPin");

    const admissionStatusMessage =
        document.getElementById("admissionStatusMessage");

    cardSection.style.display = "none";
    verifyCardBtn.disabled = true;

    async function loadAdmissionStatus() {
        try {
            const response = await fetch("/admissions/status", {
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error("Unable to check admission status.");
            }

            const data = await response.json();
            const status = String(data.status || "closed").toLowerCase();

            if (status === "open") {
                admissionStatusMessage.style.display = "none";
                cardSection.style.display = "block";
                verifyCardBtn.disabled = false;
            } else {
                admissionStatusMessage.textContent =
                    "ONLINE ADMISSION IS CURRENTLY CLOSED. " +
                    "Please check back later.";
                admissionStatusMessage.style.background = "#fdecec";
                admissionStatusMessage.style.color = "#a40000";
                cardSection.style.display = "none";
                form.style.display = "none";
            }
        } catch (error) {
            admissionStatusMessage.textContent =
                "Unable to verify admission status. Please try again later.";
            admissionStatusMessage.style.background = "#fdecec";
            admissionStatusMessage.style.color = "#a40000";
            cardSection.style.display = "none";
        }
    }

    loadAdmissionStatus();

    verifyCardBtn.addEventListener("click", async () => {
        const serial = cardSerialInput.value.trim().toUpperCase();
        const pin = cardPinInput.value.trim();

        if (!serial || !/^\d{8}$/.test(pin)) {
            showMessage(cardMessage, "Enter a valid serial number and 8-digit PIN.");
            return;
        }

        verifyCardBtn.disabled = true;
        verifyCardBtn.textContent = "VERIFYING...";

        try {
            const response = await fetch("/admission-cards/verify", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({
                    serial_number: serial,
                    pin: pin
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Card verification failed."
                );
            }

            verifiedCardSerial.value = serial;
            verifiedCardPin.value = pin;

            cardSection.style.display = "none";
            form.style.display = "block";
            form.scrollIntoView({behavior: "smooth", block: "start"});

        } catch (error) {
            showMessage(cardMessage, error.message);
        } finally {
            verifyCardBtn.disabled = false;
            verifyCardBtn.textContent = "VERIFY ADMISSION CARD";
        }
    });


    const courseSelect = document.getElementById("course_id");
    const photoInput = document.getElementById("photo");
    const photoPreview = document.getElementById("photoPreview");
    const submitBtn = document.getElementById("submitBtn");

    const resultBox = document.getElementById("resultBox");
    const printArea = document.getElementById("printArea");

    const lookupNumber = document.getElementById("lookupNumber");
    const lookupBtn = document.getElementById("lookupBtn");
    const lookupMessage = document.getElementById("lookupMessage");

    const qualificationSection =
        document.getElementById("qualificationSection");
    const jssSection = document.getElementById("jssSection");
    const ssceSection = document.getElementById("ssceSection");
    const bhoSection = document.getElementById("bhoSection");

    const jssSchool = document.getElementById("jss_school");
    const jssYear = document.getElementById("jss_completion_year");

    const examType = document.getElementById("exam_type");
    const examNumber = document.getElementById("exam_number");
    const examYear = document.getElementById("exam_year");

    const bhoCompleted = document.getElementById("bho_completed");
    const entryLevel = document.getElementById("requested_entry_level");

    const resultsInput = document.getElementById("ssce_results");
    const creditMessage = document.getElementById("creditMessage");

    let selectedPhoto = null;
    let courseNames = {};

    function showMessage(element, message, success = false) {
        element.textContent = message;
        element.style.color = success ? "green" : "red";
    }

    function setRequired(elements, required) {
        elements.forEach(element => {
            if (element) element.required = required;
        });
    }

    function hideQualifications() {
        qualificationSection.style.display = "none";
        jssSection.style.display = "none";
        ssceSection.style.display = "none";
        bhoSection.style.display = "none";

        setRequired([jssSchool, jssYear], false);
        setRequired([examType, examNumber, examYear], false);
    }

    // LOAD COURSES
    async function loadCourses() {
        try {
            const response = await fetch("/courses/");

            if (!response.ok) {
                throw new Error("Could not load courses.");
            }

            const courses = await response.json();

            courseSelect.innerHTML =
                '<option value="">Select Your Course</option>';

            if (!Array.isArray(courses) || courses.length === 0) {
                courseSelect.innerHTML =
                    '<option value="">No courses available</option>';
                return;
            }

            courses.forEach(course => {
                const option = document.createElement("option");

                option.value = course.id;
                option.textContent =
                    `${course.course_name} (${course.duration})`;

                courseNames[String(course.id)] =
                    course.course_name.trim().toLowerCase();

                courseSelect.appendChild(option);
            });

        } catch (error) {
            courseSelect.innerHTML =
                '<option value="">Unable to load courses</option>';

            console.error(error);
        }
    }

    loadCourses();

    // COURSE-BASED QUALIFICATION DISPLAY
    function updateQualificationFields() {
        hideQualifications();

        const courseName = courseNames[courseSelect.value];

        if (!courseName) return;

        qualificationSection.style.display = "block";

        if (courseName === "remedial studies") {
            jssSection.style.display = "block";

            setRequired([jssSchool, jssYear], true);
            return;
        }

        if (courseName === "basic health orientation") {
            ssceSection.style.display = "block";

            setRequired(
                [examType, examNumber, examYear],
                true
            );

            return;
        }

        if (
            courseName === "public health" ||
            courseName === "community health"
        ) {
            ssceSection.style.display = "block";
            bhoSection.style.display = "block";

            setRequired(
                [examType, examNumber, examYear],
                true
            );

            updateBHOPathway();
        }
    }

    // BHO GRADUATE / ND 2 PATHWAY
    function updateBHOPathway() {
        const isBHOGraduate =
            bhoCompleted.value === "yes" &&
            entryLevel.value === "ND 2";

        if (isBHOGraduate) {
            ssceSection.style.display = "none";

            setRequired(
                [examType, examNumber, examYear],
                false
            );

            creditMessage.textContent =
                "Your BHO qualification will be subject to college verification.";
        } else {
            ssceSection.style.display = "block";

            setRequired(
                [examType, examNumber, examYear],
                true
            );

            creditMessage.textContent = "";
        }
    }

    courseSelect.addEventListener(
        "change",
        updateQualificationFields
    );

    bhoCompleted.addEventListener(
        "change",
        updateBHOPathway
    );

    entryLevel.addEventListener(
        "change",
        updateBHOPathway
    );

    // SSCE SUBJECT OPTIONS
    const ssceSubjectRows =
        document.getElementById("ssceSubjectRows");

    const addSSCESubjectBtn =
        document.getElementById("addSSCESubjectBtn");

    const ssceSubjectOptions = [
        "Agricultural Science",
        "Animal Husbandry",
        "Arabic",
        "Art",
        "Basic Electricity",
        "Basic Electronics",
        "Biology",
        "Building Construction",
        "Business Studies",
        "Chemistry",
        "Christian Religious Studies",
        "Civic Education",
        "Clothing and Textiles",
        "Commerce",
        "Computer Studies",
        "Data Processing",
        "Economics",
        "English Language",
        "Financial Accounting",
        "Food and Nutrition",
        "French",
        "Further Mathematics",
        "Geography",
        "Government",
        "Hausa",
        "Health Education",
        "History",
        "Home Management",
        "Igbo",
        "Islamic Studies",
        "Literature in English",
        "Mathematics",
        "Metalwork",
        "Music",
        "Physical Education",
        "Physics",
        "Salesmanship",
        "Technical Drawing",
        "Yoruba"
    ];

    const ssceGrades = [
        "A1", "B2", "B3", "C4", "C5",
        "C6", "D7", "E8", "F9"
    ];

const jssResultsInput = document.getElementById("jss_results");
const jssSubjectRows = document.getElementById("jssSubjectRows");
const addJSSSubjectBtn = document.getElementById("addJSSSubjectBtn");
const jssMessage = document.getElementById("jssMessage");

function addJSSSubjectRow() {
    const rows = jssSubjectRows.querySelectorAll(".jss-row");
    if (rows.length >= 20) {
        jssMessage.textContent = "You can enter a maximum of 20 subjects.";
        return;
    }

    const row = document.createElement("div");
    row.className = "form-grid jss-row";

    const subjectGroup = document.createElement("div");
    subjectGroup.className = "form-group";
    const subjectLabel = document.createElement("label");
    subjectLabel.textContent = "JSS Subject";
    const subject = document.createElement("select");
    subject.className = "jss-subject";
    subject.innerHTML = '<option value="">Select subject</option>';
    ssceSubjectOptions.forEach(name => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        subject.appendChild(option);
    });
    subjectGroup.append(subjectLabel, subject);

    const gradeGroup = document.createElement("div");
    gradeGroup.className = "form-group";
    const gradeLabel = document.createElement("label");
    gradeLabel.textContent = "Grade";
    const grade = document.createElement("select");
    grade.className = "jss-grade";
    grade.innerHTML = '<option value="">Select grade</option>';
    ["A", "B", "C", "D", "E", "F"].forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        grade.appendChild(option);
    });
    gradeGroup.append(gradeLabel, grade);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "REMOVE";
    remove.addEventListener("click", () => {
        row.remove();
        collectJSSResults();
    });

    row.append(subjectGroup, gradeGroup, remove);
    jssSubjectRows.appendChild(row);
}

function collectJSSResults() {
    const results = {};
    const seen = new Set();

    for (const row of jssSubjectRows.querySelectorAll(".jss-row")) {
        const subject = row.querySelector(".jss-subject").value.trim();
        const grade = row.querySelector(".jss-grade").value.trim();

        if (!subject && !grade) continue;
        if (!subject || !grade) {
            throw new Error("Complete both the JSS subject and grade for each row.");
        }
        if (seen.has(subject.toLowerCase())) {
            throw new Error("Do not enter the same JSS subject more than once.");
        }

        seen.add(subject.toLowerCase());
        results[subject] = grade;
    }

    if (!Object.keys(results).length) {
        throw new Error("Enter at least one JSS subject and grade.");
    }

    jssResultsInput.value = JSON.stringify(results);
    return Object.keys(results).length;
}

for (let i = 0; i < 5; i++) addJSSSubjectRow();
addJSSSubjectBtn.addEventListener("click", addJSSSubjectRow);
jssSubjectRows.addEventListener("change", () => {
    try {
        collectJSSResults();
        jssMessage.textContent = "";
    } catch (error) {
        jssMessage.textContent = error.message;
    }
});


    function addSSCESubjectRow() {
        const currentRows =
            ssceSubjectRows.querySelectorAll(".ssce-row").length;

        if (currentRows >= 20) {
            alert("You can enter a maximum of 20 subjects.");
            return;
        }

        const row = document.createElement("div");
        row.className = "form-grid ssce-row";
        row.style.marginBottom = "12px";

        const subjectGroup = document.createElement("div");
        subjectGroup.className = "form-group";

        const subjectLabel = document.createElement("label");
        subjectLabel.textContent = `Subject ${currentRows + 1}`;

        const subjectSelect = document.createElement("select");
        subjectSelect.className = "ssce-subject";

        const subjectPlaceholder = document.createElement("option");
        subjectPlaceholder.value = "";
        subjectPlaceholder.textContent = "Select Subject";
        subjectSelect.appendChild(subjectPlaceholder);

        ssceSubjectOptions.forEach(subject => {
            const option = document.createElement("option");
            option.value = subject;
            option.textContent = subject;
            subjectSelect.appendChild(option);
        });

        subjectGroup.appendChild(subjectLabel);
        subjectGroup.appendChild(subjectSelect);

        const gradeGroup = document.createElement("div");
        gradeGroup.className = "form-group";

        const gradeLabel = document.createElement("label");
        gradeLabel.textContent = `Grade ${currentRows + 1}`;

        const gradeSelect = document.createElement("select");
        gradeSelect.className = "ssce-grade";

        const gradePlaceholder = document.createElement("option");
        gradePlaceholder.value = "";
        gradePlaceholder.textContent = "Select Grade";
        gradeSelect.appendChild(gradePlaceholder);

        ssceGrades.forEach(grade => {
            const option = document.createElement("option");
            option.value = grade;
            option.textContent = grade;
            gradeSelect.appendChild(option);
        });

        gradeGroup.appendChild(gradeLabel);
        gradeGroup.appendChild(gradeSelect);

        row.appendChild(subjectGroup);
        row.appendChild(gradeGroup);

        if (currentRows >= 5) {
            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.textContent = "REMOVE SUBJECT";
            removeButton.style.background = "#b42318";
            removeButton.style.color = "white";
            removeButton.style.marginTop = "5px";

            removeButton.addEventListener("click", () => {
                row.remove();
                updateSSCERowLabels();

                try {
                    const credits = collectSSCEResults();
                    creditMessage.textContent =
                        `Credit passes entered: ${credits}`;
                    creditMessage.style.color = "#006b45";
                } catch (error) {
                    creditMessage.textContent = error.message;
                    creditMessage.style.color = "red";
                }
            });

            const removeGroup = document.createElement("div");
            removeGroup.className = "form-group";
            removeGroup.appendChild(removeButton);
            row.appendChild(removeGroup);
        }

        ssceSubjectRows.appendChild(row);
        updateSSCERowLabels();
    }

    function updateSSCERowLabels() {
        const rows =
            ssceSubjectRows.querySelectorAll(".ssce-row");

        rows.forEach((row, index) => {
            row.querySelector(".ssce-row-label");
            row.querySelector(".form-group label").textContent =
                `Subject ${index + 1}`;

            row.querySelectorAll(".form-group label")[1].textContent =
                `Grade ${index + 1}`;
        });
    }

    // COLLECT SSCE SUBJECTS AND GRADES
    function collectSSCEResults() {
        const subjects =
            ssceSubjectRows.querySelectorAll(".ssce-subject");

        const grades =
            ssceSubjectRows.querySelectorAll(".ssce-grade");

        const results = {};
        const seenSubjects = new Set();
        let credits = 0;

        for (let i = 0; i < subjects.length; i++) {
            const subject = subjects[i].value.trim();
            const grade = grades[i].value.trim().toUpperCase();

            if (!subject && !grade) continue;

            if (!subject || !grade) {
                throw new Error(
                    "Please select both subject and grade for every row you have started."
                );
            }

            const normalizedSubject = subject.toLowerCase();

            if (seenSubjects.has(normalizedSubject)) {
                throw new Error(
                    "You cannot enter the same subject more than once."
                );
            }

            seenSubjects.add(normalizedSubject);
            results[subject] = grade;

            if (
                ["A1", "B2", "B3", "C4", "C5", "C6"].includes(grade)
            ) {
                credits++;
            }
        }

        resultsInput.value =
            Object.keys(results).length
                ? JSON.stringify(results)
                : "";

        return credits;
    }

    // INITIAL SUBJECT ROWS
    for (let i = 0; i < 9; i++) {
        addSSCESubjectRow();
    }

    addSSCESubjectBtn.addEventListener("click", () => {
        addSSCESubjectRow();
    });

    // UPDATE CREDIT COUNT FOR BOTH INITIAL AND ADDED ROWS
    ssceSubjectRows.addEventListener("change", () => {
        try {
            const credits = collectSSCEResults();

            creditMessage.textContent =
                `Credit passes entered: ${credits}`;

            creditMessage.style.color = "#006b45";

        } catch (error) {
            creditMessage.textContent = error.message;
            creditMessage.style.color = "red";
        }
    });

    // PASSPORT PREVIEW
    photoInput.addEventListener("change", () => {
        const file = photoInput.files[0];

        selectedPhoto = null;
        photoPreview.style.display = "none";

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            alert("Please select JPG, PNG or WEBP image.");
            photoInput.value = "";
            return;
        }

        if (file.size > 3 * 1024 * 1024) {
            alert("Passport photograph must not exceed 3MB.");
            photoInput.value = "";
            return;
        }

        selectedPhoto = file;

        const reader = new FileReader();

        reader.onload = event => {
            photoPreview.src = event.target.result;
            photoPreview.style.display = "block";
        };

        reader.readAsDataURL(file);
    });

    // DISPLAY APPLICATION
    function displayApplication(data) {
        resultBox.style.display = "block";
        printArea.innerHTML = "";

        const heading = document.createElement("h2");
        heading.textContent = "AUMCHST ADMISSION APPLICATION";
        printArea.appendChild(heading);

        const details = [
            ["Application Number", data.application_number],
            ["Full Name", data.full_name],
            ["Date of Birth", data.date_of_birth],
            ["Gender", data.gender],
            ["Email", data.email],
            ["Phone", data.phone],
            ["Address", data.address],
            ["Course", data.course],
            ["Examination Type", data.exam_type],
            ["Examination Number", data.exam_number],
            ["Examination Year", data.exam_year],
            ["Credit Count", data.credit_count],
            ["JSS School", data.jss_school],
            ["JSS Completion Year", data.jss_completion_year],
            ["BHO Completed", data.bho_completed],
            ["Requested Entry Level", data.requested_entry_level],
            ["Application Status", data.status]
        ];

        details.forEach(([label, value]) => {
            if (value === undefined || value === null || value === "") {
                return;
            }

            const paragraph = document.createElement("p");
            paragraph.textContent = `${label}: ${value}`;
            paragraph.style.margin = "10px 0";

            printArea.appendChild(paragraph);
        });

        if (data.jss_results) {
            try {
                const results = JSON.parse(data.jss_results);
                const title = document.createElement("h3");
                title.textContent = "JSS / Basic 9 Results";
                printArea.appendChild(title);

                Object.entries(results).forEach(([subject, grade]) => {
                    const paragraph = document.createElement("p");
                    paragraph.textContent = `${subject}: ${grade}`;
                    printArea.appendChild(paragraph);
                });
            } catch (error) {
                console.error("Could not display JSS results.");
            }
        }

        if (data.ssce_results) {
            try {
                const results = JSON.parse(data.ssce_results);

                const title = document.createElement("h3");
                title.textContent = "Examination Results";
                printArea.appendChild(title);

                Object.entries(results).forEach(([subject, grade]) => {
                    const paragraph = document.createElement("p");
                    paragraph.textContent = `${subject}: ${grade}`;
                    printArea.appendChild(paragraph);
                });

            } catch (error) {
                console.error("Could not display examination results.");
            }
        }

        const registrationNumber =
            data.registration_number || data.admission_number || "";

        const registrationInfo = document.createElement("p");

        registrationInfo.textContent = registrationNumber
            ? `Registration Number: ${registrationNumber}`
            : "Your official student registration number will be assigned upon enrollment.";

        printArea.appendChild(registrationInfo);

        if (data.photo_url) {
            const image = document.createElement("img");

            image.src = data.photo_url;
            image.alt = "Applicant Passport";
            image.style.width = "120px";
            image.style.height = "140px";
            image.style.objectFit = "cover";
            image.style.margin = "15px 0";

            printArea.appendChild(image);
        }

        const note = document.createElement("p");
        note.textContent = "Keep your Application Number safe.";
        printArea.appendChild(note);

        const oldButton =
            document.getElementById("admissionLetterBtn");

        if (oldButton) oldButton.remove();

        const oldWaiting =
            document.getElementById("admissionWaitingMessage");

        if (oldWaiting) oldWaiting.remove();

        if (["Approved", "Enrolled"].includes(data.status)) {
            const letterButton = document.createElement("button");

            letterButton.id = "admissionLetterBtn";
            letterButton.type = "button";
            letterButton.textContent = "VIEW / PRINT ADMISSION LETTER";
            letterButton.style.display = "block";
            letterButton.style.margin = "20px auto";
            letterButton.style.padding = "14px 22px";
            letterButton.style.background = "#006b45";
            letterButton.style.color = "#ffffff";
            letterButton.style.border = "none";
            letterButton.style.borderRadius = "6px";
            letterButton.style.cursor = "pointer";

            letterButton.addEventListener("click", () => {
                const letterUrl =
                    `/admission-letter.html?application=${encodeURIComponent(data.application_number)}`;

                window.open(letterUrl, "_blank");
            });

            resultBox.appendChild(letterButton);

        } else {
            const waiting = document.createElement("p");

            waiting.id = "admissionWaitingMessage";
            waiting.textContent =
                "Your admission letter will be available after approval.";

            waiting.style.color = "#a66a00";
            resultBox.appendChild(waiting);
        }

        resultBox.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
    }

    // SUBMIT APPLICATION
    form.addEventListener("submit", async event => {
        event.preventDefault();

        if (!verifiedCardSerial.value || !verifiedCardPin.value) {
            alert("Please verify your admission scratch card first.");
            return;
        }

        if (!selectedPhoto) {
            alert("Please upload your passport photograph.");
            return;
        }

        const password =
            document.getElementById("password").value;

        const confirmPassword =
            document.getElementById("confirm_password").value;

        if (password.length < 8) {
            alert("Password must contain at least 8 characters.");
            return;
        }

        if (password !== confirmPassword) {
            alert("Passwords do not match.");
            return;
        }

        if (!courseSelect.value) {
            alert("Please select a course.");
            return;
        }

        const courseName = courseNames[courseSelect.value];

        try {
            if (
                courseName === "basic health orientation" ||
                courseName === "public health" ||
                courseName === "community health"
            ) {
                const credits = collectSSCEResults();

                if (
                    courseName === "basic health orientation" &&
                    (credits < 2 || credits > 4)
                ) {
                    throw new Error(
                        "BHO admission requires 2, 3 or 4 credits."
                    );
                }

                const nd2Pathway =
                    courseName !== "basic health orientation" &&
                    bhoCompleted.value === "yes" &&
                    entryLevel.value === "ND 2";

                if (!nd2Pathway && !resultsInput.value) {
                    throw new Error(
                        "Please enter your examination subjects and grades."
                    );
                }

                if (
                    !nd2Pathway &&
                    courseName !== "basic health orientation"
                ) {
                    const results = JSON.parse(resultsInput.value);

                    const requiredSubjects = [
                        "english language",
                        "mathematics",
                        "biology",
                        "chemistry",
                        "physics"
                    ];

                    const aliases = {
                        "english language": ["english language", "english"],
                        "mathematics": ["mathematics", "maths", "math"],
                        "biology": ["biology"],
                        "chemistry": ["chemistry"],
                        "physics": ["physics"]
                    };

                    for (const subject of requiredSubjects) {
                        const found = aliases[subject].some(alias => {
                            const key = Object.keys(results).find(
                                item => item.trim().toLowerCase() === alias
                            );

                            return key &&
                                ["A1", "B2", "B3", "C4", "C5", "C6"]
                                    .includes(results[key].toUpperCase());
                        });

                        if (!found) {
                            throw new Error(
                                `Diploma requires a credit in ${subject}.`
                            );
                        }
                    }

                    if (credits < 5) {
                        throw new Error(
                            "Diploma admission requires at least 5 credits."
                        );
                    }
                }
            }

            if (courseName === "remedial studies") {
                if (!jssSchool.value.trim() || !jssYear.value) {
                    throw new Error(
                        "Remedial applicants must provide their JSS school and completion year."
                    );
                }
                collectJSSResults();
            }

        } catch (error) {
            alert(error.message);
            return;
        }

        const formData = new FormData(form);

        submitBtn.disabled = true;
        submitBtn.textContent = "SUBMITTING APPLICATION...";

        try {
            const response = await fetch(
                "/admissions/online-apply",
                {
                    method: "POST",
                    body: formData
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Application submission failed."
                );
            }

            displayApplication(data.application || data);

            form.reset();
            form.style.display = "none";
            cardSection.style.display = "block";
            cardSection.innerHTML =
                "<h3 style='color:#006b45;'>Application Submitted Successfully</h3>" +
                "<p>Your admission card has been used and cannot be used again.</p>" +
                "<p>Please keep your Application Number safe.</p>";

            selectedPhoto = null;
            photoPreview.src = "";
            photoPreview.style.display = "none";

            document.querySelectorAll(
                ".ssce-subject, .ssce-grade"
            ).forEach(input => input.value = "");

            hideQualifications();
            creditMessage.textContent = "";

            alert(
                "Your application was submitted successfully. " +
                "Keep your Application Number safe."
            );

        } catch (error) {
            alert(error.message);

        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent =
                "SUBMIT ADMISSION APPLICATION";
        }
    });

    // APPLICATION LOOKUP
    lookupBtn.addEventListener("click", async () => {
        const number = lookupNumber.value.trim();

        if (!number) {
            showMessage(
                lookupMessage,
                "Please enter your Application Number."
            );
            return;
        }

        lookupBtn.disabled = true;
        lookupBtn.textContent = "SEARCHING...";

        try {
            const response = await fetch(
                `/admissions/public/${encodeURIComponent(number)}`
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Application not found."
                );
            }

            displayApplication(data);

            showMessage(
                lookupMessage,
                "Application found successfully.",
                true
            );

        } catch (error) {
            showMessage(lookupMessage, error.message);

        } finally {
            lookupBtn.disabled = false;
            lookupBtn.textContent = "FIND APPLICATION";
        }
    });
});
