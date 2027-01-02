import { getComplaint, setResolutionChecklistItem } from "./store.js";

const complaintId = new URLSearchParams(window.location.search).get("id");
const checklistItems = [
  ["siteVisited", "Site visited"],
  ["workCompleted", "Work completed"],
  ["evidenceNoted", "Evidence noted"],
  ["residentInformed", "Resident informed"]
];

function renderChecklist() {
  const container = document.getElementById("resolution-checklist");
  if (!container || !complaintId) return;
  const complaint = getComplaint(complaintId);
  if (!complaint) return;
  const checklist = complaint.resolutionChecklist || {};
  container.replaceChildren();
  checklistItems.forEach(([key, label]) => {
    const wrapper = document.createElement("label");
    wrapper.className = "checklist-item";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = checklist[key] === true;
    checkbox.addEventListener("change", () => {
      try {
        setResolutionChecklistItem(complaintId, key, checkbox.checked);
        renderChecklist();
        window.dispatchEvent(new Event("complaint-data-refresh"));
      } catch (error) {
        checkbox.checked = !checkbox.checked;
        const feedback = document.getElementById("addon-live-region");
        feedback.textContent = error.message;
      }
    });
    const text = document.createElement("span");
    text.textContent = label;
    wrapper.append(checkbox, text);
    container.append(wrapper);
  });
  const complete = checklistItems.every(([key]) => checklist[key] === true);
  const resolveButton = [...document.querySelectorAll("#status-actions button")]
    .find((button) => button.textContent === "Resolve");
  if (resolveButton) {
    resolveButton.disabled = !complete || resolveButton.dataset.transitionBlocked === "true";
    resolveButton.title = complete ? "" : "Complete all four resolution checklist items before resolving.";
    resolveButton.setAttribute("aria-describedby", "resolution-checklist-help");
  }
  document.getElementById("resolution-checklist-help").textContent = complete
    ? "All items are complete. The complaint can be resolved when its status allows."
    : "Complete every item before resolving the complaint.";
}

renderChecklist();
window.addEventListener("complaint-rendered", renderChecklist);
