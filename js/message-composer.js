import {
  addInternalNote,
  addPublicUpdate,
  getComplaint,
  getComplaintDraft,
  saveComplaintDraft
} from "./store.js";

const complaintId = new URLSearchParams(window.location.search).get("id");
const templates = {
  acknowledgement: "Hello {name}, we received your report {ref} in {category}. We will review it and share updates here.",
  update: "Hello {name}, we are working on report {ref} for {category}. We will post another update when there is progress.",
  information: "Hello {name}, we need a little more information about report {ref} for {category}. Please reply with the requested details."
};
let activeTab = "public";
const saveTimers = { public: 0, internal: 0 };

function renderComposer() {
  const container = document.getElementById("message-composer");
  const complaint = getComplaint(complaintId);
  if (!container || !complaint) return;
  container.replaceChildren();

  const tabs = document.createElement("div");
  tabs.className = "tab-list composer-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Message type");
  [["public", "Public reply"], ["internal", "Internal note"]].forEach(([key, label]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab-button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(activeTab === key));
    button.tabIndex = activeTab === key ? 0 : -1;
    button.textContent = label;
    button.addEventListener("click", () => {
      activeTab = key;
      renderComposer();
    });
    button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        activeTab = activeTab === "public" ? "internal" : "public";
        renderComposer();
        container.querySelector('[aria-selected="true"]')?.focus();
      }
    });
    tabs.append(button);
  });

  const form = document.createElement("div");
  form.className = "composer-form";
  if (activeTab === "public") {
    const templateLabel = document.createElement("label");
    templateLabel.htmlFor = "composer-template";
    templateLabel.textContent = "Response template";
    const templateSelect = document.createElement("select");
    templateSelect.className = "form-control";
    templateSelect.id = "composer-template";
    templateSelect.add(new Option("Choose a template", ""));
    Object.keys(templates).forEach((key) => {
      templateSelect.add(new Option(key[0].toUpperCase() + key.slice(1), key));
    });
    form.append(templateLabel, templateSelect);
  }

  const label = document.createElement("label");
  label.htmlFor = "composer-text";
  label.textContent = activeTab === "public" ? "Public reply" : "Internal note";
  const textarea = document.createElement("textarea");
  textarea.className = "form-control";
  textarea.id = "composer-text";
  textarea.rows = 4;
  textarea.maxLength = 2000;
  textarea.value = getComplaintDraft(complaintId, activeTab);
  form.append(label, textarea);

  let preview = null;
  if (activeTab === "public") {
    const previewToggle = document.createElement("label");
    previewToggle.className = "preview-toggle";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    const toggleText = document.createElement("span");
    toggleText.textContent = "Resident preview";
    previewToggle.append(checkbox, toggleText);
    preview = document.createElement("div");
    preview.className = "resident-preview";
    preview.setAttribute("aria-live", "polite");
    preview.hidden = true;
    checkbox.addEventListener("change", () => {
      preview.hidden = !checkbox.checked;
      updatePreview();
    });
    form.append(previewToggle, preview);
    templateSelect.addEventListener("change", () => {
      if (!templateSelect.value) return;
      const text = templates[templateSelect.value]
        .replaceAll("{name}", "Resident")
        .replaceAll("{ref}", complaint.reference)
        .replaceAll("{category}", complaint.category);
      textarea.value = text;
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  const feedback = document.createElement("p");
  feedback.className = "composer-feedback";
  feedback.setAttribute("role", "status");
  const send = document.createElement("button");
  send.type = "button";
  send.className = "primary-button";
  send.textContent = activeTab === "public" ? "Send public reply" : "Save internal note";
  send.addEventListener("click", () => {
    try {
      const text = textarea.value.trim();
      if (!text) throw new Error("Enter a message before saving.");
      if (activeTab === "public") addPublicUpdate(complaintId, text);
      else addInternalNote(complaintId, text);
      saveComplaintDraft(complaintId, activeTab, "");
      feedback.textContent = activeTab === "public" ? "Public reply sent." : "Internal note saved.";
      window.dispatchEvent(new Event("complaint-data-refresh"));
      renderComposer();
    } catch (error) {
      feedback.textContent = error.message;
    }
  });
  textarea.addEventListener("input", () => {
    if (preview && !preview.hidden) updatePreview();
    const draftKind = activeTab;
    window.clearTimeout(saveTimers[draftKind]);
    saveTimers[draftKind] = window.setTimeout(() => {
      try {
        saveComplaintDraft(complaintId, draftKind, textarea.value);
      } catch (error) {
        feedback.textContent = error.message;
      }
    }, 500);
  });
  function updatePreview() {
    if (!preview) return;
    preview.replaceChildren();
    const history = [
      ...complaint.status_events.filter((event) => event.public_message).map((event) => event.public_message),
      ...(complaint.public_updates || []).map((update) => update.message)
    ];
    history.forEach((message) => {
      const item = document.createElement("p");
      item.textContent = message;
      preview.append(item);
    });
    const draft = document.createElement("p");
    draft.textContent = textarea.value || "The resident preview is empty.";
    preview.append(draft);
  }
  form.append(feedback, send);
  container.append(tabs, form);
}

if (complaintId) renderComposer();
window.addEventListener("complaint-rendered", renderComposer);
