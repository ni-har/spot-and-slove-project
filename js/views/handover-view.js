import { getHandoverSummary, setHandoverNote as saveCaseNote, setOfficerHandoverNote } from "../store.js";
import { createLink, createPanel, createTable } from "./dom.js";

export function renderHandover(container) {
  const summary = getHandoverSummary();
  const panel = createPanel("Shift handover", "Add a note for the next shift and include concise notes for open cases.");
  const form = document.createElement("form");
  form.className = "addon-form";
  const label = document.createElement("label");
  label.htmlFor = "officer-handover-note";
  label.textContent = "Officer handover note";
  const textarea = document.createElement("textarea");
  textarea.id = label.htmlFor;
  textarea.className = "form-control";
  textarea.rows = 3;
  textarea.maxLength = 2000;
  textarea.required = true;
  textarea.placeholder = summary.officer?.note || "What should the next shift know?";
  const button = document.createElement("button");
  button.type = "submit";
  button.className = "primary-button";
  button.textContent = "Save handover";
  form.append(label, textarea, button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      setOfficerHandoverNote(textarea.value);
      window.location.reload();
    } catch (error) {
      panel.append(Object.assign(document.createElement("p"), { textContent: error.message, className: "error-state" }));
    }
  });
  panel.append(form);
  const print = document.createElement("button");
  print.type = "button";
  print.className = "secondary-button";
  print.textContent = "Print handover summary";
  print.addEventListener("click", () => window.print());
  panel.append(print);
  const list = document.createElement("div");
  list.className = "handover-cases";
  summary.cases.forEach((item) => {
    const row = document.createElement("section");
    row.className = "handover-case";
    row.append(createLink(item));
    const current = document.createElement("p");
    current.textContent = `Status: ${item.status} · Priority: ${item.priority}`;
    row.append(current);
    if (item.handover) {
      const previous = document.createElement("p");
      previous.textContent = `Handed over by ${item.handover.displayName}: ${item.handover.note}`;
      row.append(previous);
    }
    const caseForm = document.createElement("form");
    caseForm.className = "addon-form";
    const caseLabel = document.createElement("label");
    caseLabel.textContent = "Case handover note";
    const caseNote = document.createElement("textarea");
    caseNote.className = "form-control";
    caseNote.rows = 2;
    caseNote.maxLength = 2000;
    caseNote.required = true;
    caseNote.setAttribute("aria-label", `Handover note for ${item.reference}`);
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "secondary-button";
    save.textContent = "Save case note";
    caseForm.append(caseLabel, caseNote, save);
    caseForm.addEventListener("submit", (event) => {
      event.preventDefault();
      try {
        saveCaseNote(item.id, caseNote.value);
        caseNote.value = "";
        caseNote.placeholder = "Saved. Reload the handover view to see the latest note.";
      } catch (error) {
        caseNote.setCustomValidity(error.message);
        caseNote.reportValidity();
      }
    });
    row.append(caseForm);
    list.append(row);
  });
  panel.append(list);
  container.append(panel);
}
