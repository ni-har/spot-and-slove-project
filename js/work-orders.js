import {
  getCategories,
  getCurrentOfficer,
  getWorkOrderSettings,
  getWorkOrders,
  getWorkOrdersForComplaint,
  saveWorkOrder
} from "./store.js";
import { createEmpty, createLink, createPanel, createTable } from "./views/dom.js";

const statuses = ["Draft", "Issued", "In progress", "Completed"];

function textField(form, labelText, name, type = "text", required = false) {
  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.className = "form-control";
  input.name = name;
  input.type = type;
  input.required = required;
  label.htmlFor = `work-order-${name}`;
  label.textContent = labelText;
  input.id = label.htmlFor;
  field.append(label, input);
  form.append(field);
  return input;
}

function downloadCsv(rows, name) {
  const quote = (value) => {
    const text = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const content = rows.map((row) => row.map(quote).join(",")).join("\r\n");
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makePrintSheet(workOrder) {
  document.getElementById("work-order-print-sheet")?.remove();
  const complaint = workOrder.complaint;
  const sheet = document.createElement("section");
  sheet.id = "work-order-print-sheet";
  sheet.className = "work-order-print-sheet";
  sheet.setAttribute("aria-label", `Printable work order ${workOrder.number}`);
  const title = document.createElement("h1");
  title.textContent = "Work order";
  const table = document.createElement("dl");
  table.className = "detail-facts";
  [
    ["Work order number", workOrder.number],
    ["Complaint reference", complaint.reference],
    ["Category", workOrder.category],
    ["Location", complaint.location || "Not recorded"],
    ["Description", complaint.description],
    ["Contractor or team", workOrder.contractor],
    ["Work type", workOrder.workType],
    ["Estimated start", workOrder.estimatedStartDate],
    ["Estimated completion", workOrder.estimatedCompletionDate],
    ["Estimated cost", workOrder.estimatedCost === null
      ? "Not specified"
      : `${workOrder.estimatedCost} ${getWorkOrderSettings().currencyLabel}`],
    ["Work notes", workOrder.notes || "None"]
  ].forEach(([labelText, value]) => {
    const pair = document.createElement("div");
    const label = document.createElement("dt");
    const detail = document.createElement("dd");
    label.textContent = labelText;
    detail.textContent = value;
    pair.append(label, detail);
    table.append(pair);
  });
  const signatures = document.createElement("div");
  signatures.className = "work-order-signatures";
  ["Officer signature", "Contractor or team signature", "Date"].forEach((labelText) => {
    const line = document.createElement("p");
    line.textContent = `${labelText}: __________________________________`;
    signatures.append(line);
  });
  sheet.append(title, table, signatures);
  document.body.append(sheet);
  document.body.classList.add("printing-work-order");
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-work-order");
  }, { once: true });
  window.print();
}

function showEditor(complaintId, workOrder = null, onSaved = () => {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "action-dialog";
  dialog.setAttribute("aria-labelledby", "work-order-dialog-title");
  const form = document.createElement("form");
  const title = document.createElement("h2");
  title.id = "work-order-dialog-title";
  title.textContent = workOrder ? `Edit ${workOrder.number}` : "New work order";
  const help = document.createElement("p");
  help.textContent = "Dates use your browser's local calendar. Resident contact details are not included.";
  const contractor = textField(form, "Contractor or team", "contractor", "text", true);
  const workType = textField(form, "Work type", "workType", "text", true);
  const start = textField(form, "Estimated start date", "estimatedStartDate", "date", true);
  const completion = textField(form, "Estimated completion date", "estimatedCompletionDate", "date", true);
  const cost = textField(form, `Estimated cost (${getWorkOrderSettings().currencyLabel}, optional)`, "estimatedCost", "number");
  cost.step = "0.01";
  const notes = document.createElement("textarea");
  notes.className = "form-control";
  notes.name = "notes";
  notes.rows = 3;
  const notesField = document.createElement("div");
  notesField.className = "field";
  const notesLabel = document.createElement("label");
  notesLabel.htmlFor = "work-order-notes";
  notesLabel.textContent = "Work notes";
  notes.id = notesLabel.htmlFor;
  notesField.append(notesLabel, notes);
  const statusField = document.createElement("div");
  statusField.className = "field";
  const statusLabel = document.createElement("label");
  statusLabel.htmlFor = "work-order-status";
  statusLabel.textContent = "Work order status";
  const status = document.createElement("select");
  status.className = "form-control";
  status.id = statusLabel.htmlFor;
  status.name = "status";
  statuses.forEach((item) => status.add(new Option(item, item)));
  statusField.append(statusLabel, status);
  const error = document.createElement("p");
  error.className = "tool-feedback";
  error.setAttribute("role", "alert");
  error.hidden = true;
  const actions = document.createElement("div");
  actions.className = "dialog-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "secondary-button";
  cancel.textContent = "Cancel";
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "primary-button";
  save.textContent = workOrder ? "Save work order" : "Create work order";
  actions.append(cancel, save);
  form.append(start.parentElement, completion.parentElement, cost.parentElement, notesField, statusField, error, actions);
  dialog.append(title, help, form);
  document.body.append(dialog);

  if (workOrder) {
    contractor.value = workOrder.contractor;
    workType.value = workOrder.workType;
    start.value = workOrder.estimatedStartDate;
    completion.value = workOrder.estimatedCompletionDate;
    cost.value = workOrder.estimatedCost ?? "";
    notes.value = workOrder.notes || "";
    status.value = workOrder.status;
  }
  const returnFocus = document.activeElement;
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (returnFocus?.isConnected) returnFocus.focus();
    else [...document.querySelectorAll("button[data-work-order-trigger]")]
      .find((button) => button.dataset.workOrderTrigger === complaintId)?.focus();
  }, { once: true });
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    try {
      const saved = saveWorkOrder(complaintId, {
        contractor: contractor.value,
        workType: workType.value,
        estimatedStartDate: start.value,
        estimatedCompletionDate: completion.value,
        estimatedCost: cost.value,
        notes: notes.value,
        status: status.value
      }, workOrder?.id || null);
      dialog.close();
      onSaved(saved);
      window.dispatchEvent(new Event("complaint-data-refresh"));
      window.setTimeout(() => {
        [...document.querySelectorAll("button[data-work-order-trigger]")]
          .find((button) => button.dataset.workOrderTrigger === complaintId)?.focus();
      }, 0);
    } catch (saveError) {
      error.textContent = saveError.message || "The work order could not be saved.";
      error.hidden = false;
    }
  });
  dialog.showModal();
  contractor.focus();
}

export function mountComplaintWorkOrders(container, complaintId) {
  const panel = createPanel("Work order", "Contractor or team assignment and planned work details.");
  panel.classList.add("detail-panel");
  const orders = getWorkOrdersForComplaint(complaintId);
  if (!orders.length) panel.append(createEmpty("No work orders have been created for this complaint."));
  orders.forEach((workOrder) => {
    const item = document.createElement("article");
    item.className = "addon-panel-body";
    const heading = document.createElement("h3");
    heading.textContent = `${workOrder.number} · ${workOrder.status}`;
    const details = document.createElement("p");
    details.textContent = `${workOrder.contractor} · ${workOrder.workType} · Estimated completion ${workOrder.estimatedCompletionDate}`;
    const cost = document.createElement("p");
    cost.textContent = workOrder.estimatedCost === null
      ? "Estimated cost: Not specified"
      : `Estimated cost: ${workOrder.estimatedCost} ${getWorkOrderSettings().currencyLabel}`;
    const actions = document.createElement("div");
    actions.className = "detail-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "secondary-button";
    edit.textContent = "Edit work order";
    edit.dataset.workOrderTrigger = complaintId;
    edit.addEventListener("click", () => showEditor(complaintId, workOrder, () => {
      mountComplaintWorkOrders(container, complaintId);
    }));
    const print = document.createElement("button");
    print.type = "button";
    print.className = "secondary-button";
    print.textContent = "Print work order";
    print.addEventListener("click", () => makePrintSheet(workOrder));
    actions.append(edit, print);
    item.append(heading, details, cost, actions);
    panel.append(item);
  });
  const add = document.createElement("button");
  add.type = "button";
  add.className = "primary-button";
  add.textContent = "Create work order";
  add.dataset.workOrderTrigger = complaintId;
  add.addEventListener("click", () => showEditor(complaintId, null, () => {
    mountComplaintWorkOrders(container, complaintId);
  }));
  panel.append(add);
  container.replaceChildren(panel);
}

export function renderWorkOrdersView(container) {
  const officer = getCurrentOfficer();
  const panel = createPanel("Work orders", "Work orders for complaints in your assigned categories.");
  const filters = document.createElement("div");
  filters.className = "report-tools";
  const status = document.createElement("select");
  status.className = "form-control";
  status.setAttribute("aria-label", "Filter work orders by status");
  status.add(new Option("All statuses", ""));
  statuses.forEach((item) => status.add(new Option(item, item)));
  const category = document.createElement("select");
  category.className = "form-control";
  category.setAttribute("aria-label", "Filter work orders by category");
  category.add(new Option("All assigned categories", ""));
  getCategories()
    .filter((item) => officer.assignedCategoryIds.includes(item.id))
    .forEach((item) => category.add(new Option(item.name, item.id)));
  const overdue = document.createElement("label");
  const overdueOnly = document.createElement("input");
  overdueOnly.type = "checkbox";
  overdue.append(overdueOnly, document.createTextNode(" Overdue completion date"));
  const exportButton = document.createElement("button");
  exportButton.type = "button";
  exportButton.className = "secondary-button";
  exportButton.textContent = "Export CSV";
  filters.append(status, category, overdue, exportButton);
  const results = document.createElement("div");
  panel.append(filters, results);
  container.append(panel);
  function render() {
    const items = getWorkOrders({
      status: status.value,
      categoryId: category.value,
      overdue: overdueOnly.checked
    });
    results.replaceChildren();
    if (!items.length) {
      results.append(createEmpty("No work orders match these filters."));
      return;
    }
    results.append(createTable(
      ["Work order", "Complaint", "Category", "Contractor or team", "Work type", "Estimated completion", "Status"],
      items.map((item) => [
        item.number,
        item.complaint ? createLink(item.complaint) : "",
        item.category,
        item.contractor,
        item.workType,
        item.estimatedCompletionDate,
        item.status
      ])
    ));
  }
  [status, category, overdueOnly].forEach((control) => control.addEventListener("change", render));
  exportButton.addEventListener("click", () => {
    const items = getWorkOrders({
      status: status.value,
      categoryId: category.value,
      overdue: overdueOnly.checked
    });
    downloadCsv([
      ["Work order", "Complaint reference", "Category", "Contractor or team", "Work type", "Start date", "Completion date", `Estimated cost (${getWorkOrderSettings().currencyLabel})`, "Status"],
      ...items.map((item) => [
        item.number,
        item.complaint?.reference || "",
        item.category,
        item.contractor,
        item.workType,
        item.estimatedStartDate,
        item.estimatedCompletionDate,
        item.estimatedCost ?? "",
        item.status
      ])
    ], "work-orders.csv");
  });
  render();
}
