document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("publicComplaintForm");
    const trackForm = document.getElementById("complaintTrackForm");
    const submitMessage = document.getElementById("complaintSubmitMessage");
    const trackMessage = document.getElementById("complaintTrackMessage");

    if (form) {
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            submitMessage.textContent = "Submitting complaint...";

            const data = {
                submitted_by: document.getElementById("complaintName").value.trim(),
                user_type: document.getElementById("complaintUserType").value,
                subject: document.getElementById("complaintSubject").value.trim(),
                category: document.getElementById("complaintCategory").value,
                description: document.getElementById("complaintDescription").value.trim(),
                priority: "normal"
            };

            try {
                const response = await fetch("/complaints/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(data)
                });

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.detail || "Unable to submit complaint.");
                }

                const ticket = result.complaint.ticket_number;
                submitMessage.textContent =
                    "Complaint submitted successfully. Your Ticket Number is: " + ticket +
                    ". Please keep it safe for tracking.";

                form.reset();
            } catch (error) {
                submitMessage.textContent = error.message;
            }
        });
    }

    if (trackForm) {
        trackForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            trackMessage.textContent = "Checking complaint status...";

            const ticket = document.getElementById("complaintTicket").value.trim();

            try {
                const response = await fetch(
                    "/complaints/track/" + encodeURIComponent(ticket)
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.detail || "Complaint not found.");
                }

                trackMessage.replaceChildren();

                const details = [
                    ["Ticket Number", result.ticket_number],
                    ["Subject", result.subject],
                    ["Category", result.category],
                    ["Status", result.status],
                    ["Priority", result.priority],
                    ["College Response", result.admin_response || "No response yet."]
                ];

                details.forEach(([label, value]) => {
                    const paragraph = document.createElement("p");
                    const strong = document.createElement("strong");
                    strong.textContent = label + ": ";
                    paragraph.append(strong, document.createTextNode(value || "-"));
                    trackMessage.appendChild(paragraph);
                });
            } catch (error) {
                trackMessage.textContent = error.message;
            }
        });
    }
});
