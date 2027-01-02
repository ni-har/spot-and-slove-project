import {
  addRecentlyViewed,
  getComplaint,
  getCurrentOfficer,
  getPinnedComplaints,
  getRecentlyViewed,
  scheduleFieldVisit,
  setComplaintPinned,
  setHandoverNote,
  toggleComplaintTag
} from "./store.js";

const complaintId = new URLSearchParams(window.location.search).get("id");
const supportedTags = ["Recurring", "Needs contractor", "Safety risk"];

function renderTools() {
  const complaint = getComplaint(complaintId);
  const officer = getCurrentOfficer();
  const column = document.querySelector(".detail-main-column");
  if (!complaint || !column) return;
  let panel = document.getElementById("complaint-tools-panel");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "complaint-tools-panel";
    panel.className = "dashboard-panel detail-panel";
    panel.setAttribute("aria-labelledby", "complaint-tools-title");
    panel.innerHTML = '<div class="panel-heading"><div><h2 id="complaint-tools-title">Case tools</h2><p>Watchlist, tags, field visit and handover.</p></div></div><div class="addon-panel-body" id="complaint-tools"></div>';
    column.append(panel);
  }
  const body = panel.querySelector("#complaint-tools");
  body.replaceChildren();

  const privacy = document.createElement("p");
  privacy.className = "privacy-badge";
  privacy.textContent = "Contact details hidden. Only assigned officers may view identity fields.";
  body.append(privacy);

  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = "secondary-button";
  const isPinned = complaint.pinnedBy?.includes(officer.id) || false;
  pin.textContent = isPinned ? "Pinned — remove from watchlist" : "Pin complaint";
  pin.setAttribute("aria-pressed", String(isPinned));
  pin.addEventListener("click", () => {
    try {
      setComplaintPinned(complaintId, !isPinned);
      renderTools();
    } catch (error) {
      feedback.textContent = error.message;
    }
  });
  body.append(pin);

  const tags = document.createElement("fieldset");
  tags.className = "tag-list";
  const legend = document.createElement("legend");
  legend.textContent = "Tags";
  tags.append(legend);
  supportedTags.forEach((tag) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = complaint.tags?.includes(tag) || false;
    checkbox.addEventListener("change", () => {
      try {
        toggleComplaintTag(complaintId, tag, checkbox.checked);
      } catch (error) {
        feedback.textContent = error.message;
      }
    });
    label.append(checkbox, document.createTextNode(tag));
    tags.append(label);
  });
  body.append(tags);

  const visitForm = document.createElement("form");
  visitForm.className = "field addon-form";
  const visitLabel = document.createElement("label");
  visitLabel.htmlFor = "field-visit-at";
  visitLabel.textContent = "Schedule field visit";
  const visitInput = document.createElement("input");
  visitInput.type = "datetime-local";
  visitInput.id = "field-visit-at";
  visitInput.className = "form-control";
  visitInput.required = true;
  const visitNote = document.createElement("input");
  visitNote.type = "text";
  visitNote.className = "form-control";
  visitNote.maxLength = 1000;
  visitNote.setAttribute("aria-label", "Visit note");
  visitNote.placeholder = "Visit note (optional)";
  const visitSubmit = document.createElement("button");
  visitSubmit.type = "submit";
  visitSubmit.className = "secondary-button";
  visitSubmit.textContent = "Schedule visit";
  visitForm.append(visitLabel, visitInput, visitNote, visitSubmit);
  visitForm.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      scheduleFieldVisit(complaintId, visitInput.value, visitNote.value);
      feedback.textContent = "Field visit scheduled.";
      window.dispatchEvent(new Event("complaint-data-refresh"));
    } catch (error) {
      feedback.textContent = error.message;
    }
  });
  body.append(visitForm);

  const handoverForm = document.createElement("form");
  handoverForm.className = "field addon-form";
  const handoverLabel = document.createElement("label");
  handoverLabel.htmlFor = "case-handover-note";
  handoverLabel.textContent = "Handover note";
  const handoverInput = document.createElement("textarea");
  handoverInput.id = "case-handover-note";
  handoverInput.className = "form-control";
  handoverInput.rows = 2;
  handoverInput.maxLength = 2000;
  handoverInput.placeholder = complaint.handoverNotes?.at(-1)?.note || "Add a case handover note";
  const handoverSubmit = document.createElement("button");
  handoverSubmit.type = "submit";
  handoverSubmit.className = "secondary-button";
  handoverSubmit.textContent = "Save handover note";
  handoverForm.append(handoverLabel, handoverInput, handoverSubmit);
  handoverForm.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      setHandoverNote(complaintId, handoverInput.value);
      handoverInput.value = "";
      feedback.textContent = "Handover note saved.";
      window.dispatchEvent(new Event("complaint-data-refresh"));
    } catch (error) {
      feedback.textContent = error.message;
    }
  });
  body.append(handoverForm);

  const print = document.createElement("button");
  print.type = "button";
  print.className = "secondary-button";
  print.textContent = "Print complaint";
  print.addEventListener("click", () => window.print());
  body.append(print);

  const pinnedList = document.createElement("div");
  pinnedList.className = "tool-link-list";
  const pinnedHeading = document.createElement("h3");
  pinnedHeading.textContent = "Pinned complaints";
  pinnedList.append(pinnedHeading);
  getPinnedComplaints().forEach((item) => {
    const link = document.createElement("a");
    link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`;
    link.textContent = `${item.reference} — ${item.title}`;
    pinnedList.append(link);
  });
  const recentHeading = document.createElement("h3");
  recentHeading.textContent = "Recently viewed";
  pinnedList.append(recentHeading);
  getRecentlyViewed().forEach((item) => {
    const link = document.createElement("a");
    link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`;
    link.textContent = `${item.reference} — ${item.title}`;
    pinnedList.append(link);
  });
  body.append(pinnedList);

  let feedback = body.querySelector(".tool-feedback");
  if (!feedback) {
    feedback = document.createElement("p");
    feedback.className = "tool-feedback";
    feedback.setAttribute("role", "status");
    body.append(feedback);
  }
}

if (complaintId) {
  try {
    addRecentlyViewed(complaintId);
    renderTools();
  } catch (error) {
    const region = document.getElementById("addon-live-region");
    if (region) region.textContent = error.message;
  }
}
window.addEventListener("complaint-rendered", renderTools);
