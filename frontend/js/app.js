// HOMEPAGE: DISPLAY FOUR MAIN ACADEMIC PROGRAMMES

const programmes = [
    {
        name: "Basic Health Orientation",
        code: "BHO",
        level: "Level 1"
    },
    {
        name: "Remedial Studies",
        code: "RM",
        level: "Level 1"
    },
    {
        name: "Community Health",
        code: "CM",
        level: "ND1 - ND3"
    },
    {
        name: "Public Health",
        code: "PH",
        level: "ND1 - ND2"
    }
];

function loadCourses() {
    const container = document.getElementById("course-list");

    if (!container) {
        console.error("Programme container was not found.");
        return;
    }

    container.replaceChildren();

    programmes.forEach(programme => {
        const card = document.createElement("div");
        card.className = "course-card";

        const title = document.createElement("h3");
        title.textContent = programme.name;

        const code = document.createElement("p");
        code.textContent = `Programme Code: ${programme.code}`;

        const level = document.createElement("p");
        level.textContent = `Academic Level: ${programme.level}`;

        card.append(title, code, level);
        container.appendChild(card);
    });
}

loadCourses();
