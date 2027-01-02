import {
  getDelayReasons,
  getDelayReasonStats,
  isComplaintOverdue,
  recordDelayReason
} from "./store.js";
import { createEmpty, createPanel, createTable } from "./views/dom.js";

const reasons = [
  "Waiting for contractor",
  "Weather",
  "Material shortage",
  "Waiting for resident",
  "Other"
];

function exportCsv(rows) {
  const csv = rows.map((row) => row.map((value) => (
    `"${(/^[=+\-@\t\r]/.test(String(value ?? "")) ? "'" : "")
      + String(value ?? "").replaceAll('"', '""')}"`
  )).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "delay-reasons.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountComplaintDelayReasons(container, complaintId) {
  const panel = createPanel("Delay reasons", "SLA-paused time for Needs information complaints is excluded.");
  panel.classList.add("detail-panel");
  const entries = getDelayReasons(complaintId);
  if (entries.length) {
    panel.append(createTable(
      ["Reason", "Recorded", "Officer", "Days overdue at record"],
      entries.map((item) => [
        item.reason === "Other" && item.otherNote ? `Other: ${item.otherNote}` : item.reason,
        new Date(item.timestamp).toLocaleString(),
        item.officerName || item.officerId,
        item.daysOverdueAtRecord
      ])
    ));
  } else {
    panel.append(createEmpty("No delay reasons have been recorded."));
  }
  if (isComplaintOverdue(complaintId)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button";
    button.textContent = "Delay reason";
    button.dataset.delayFor = complaintId;
    button.addEventListener("click", () => openDelayReasonDialog(complaintId, () => {
      mountComplaintDelayReasons(container, complaintId);
    }));
    panel.append(button);
  }
  container.replaceChildren(panel);
}

export function openDelayReasonDialog(complaintId, onSaved = () => {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "action-dialog";
  dialog.setAttribute("aria-labelledby", "delay-reason-title");
  const form = document.createElement("form");
  const title = document.createElement("h2");
  title.id = "delay-reason-title";
  title.textContent = "Record delay reason";
  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("label");
  label.htmlFor = "delay-reason-choice";
  label.textContent = "Reason";
  const select = document.createElement("select");
  select.id = label.htmlFor;
  select.name = "reason";
  select.className = "form-control";
  select.required = true;
  reasons.forEach((reason) => select.add(new Option(reason, reason)));
  field.append(label, select);
  const otherField = document.createElement("div");
  otherField.className = "field";
  otherField.hidden = true;
  const otherLabel = document.createElement("label");
  otherLabel.htmlFor = "delay-reason-other";
  otherLabel.textContent = "Brief explanation";
  const other = document.createElement("textarea");
  other.className = "form-control";
  other.id = otherLabel.htmlFor;
  other.rows = 2;
  other.maxLength = 500;
  otherField.append(otherLabel, other);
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
  save.textContent = "Save reason";
  actions.append(cancel, save);
  form.append(field, otherField, error, actions);
  dialog.append(title, form);
  document.body.append(dialog);
  const returnFocus = document.activeElement;
  select.addEventListener("change", () => {
    otherField.hidden = select.value !== "Other";
    other.required = select.value === "Other";
  });
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (returnFocus?.isConnected) returnFocus.focus();
    else {
      const trigger = [...document.querySelectorAll("button[data-delay-for]")]
        .find((button) => button.dataset.delayFor === complaintId);
      (trigger || document.getElementById("detail-content")
        || document.getElementById("app-view"))?.focus();
    }
  }, { once: true });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    try {
      recordDelayReason(complaintId, select.value, other.value);
      dialog.close();
      onSaved();
      window.dispatchEvent(new Event("complaint-data-refresh"));
      window.setTimeout(() => {
        const trigger = [...document.querySelectorAll("button[data-delay-for]")]
          .find((button) => button.dataset.delayFor === complaintId);
        (trigger || document.getElementById("detail-content")
          || document.getElementById("app-view"))?.focus();
      }, 0);
    } catch (saveError) {
      error.textContent = saveError.message || "The delay reason could not be saved.";
      error.hidden = false;
    }
  });
  dialog.showModal();
  select.focus();
}

function drawDelayChart(container, stats) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "report-svg");
  svg.setAttribute("viewBox", "0 0 720 320");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-labelledby", "delay-chart-title delay-chart-description");
  const title = document.createElementNS(svg.namespaceURI, "title");
  title.setAttribute("id", "delay-chart-title");
  title.textContent = "Delay reasons and average days overdue";
  const desc = document.createElementNS(svg.namespaceURI, "desc");
  desc.setAttribute("id", "delay-chart-description");
  desc.textContent = stats.map((item) => (
    `${item.reason}: ${item.count} records; average ${item.averageDaysOverdue} days overdue`
  )).join("; ") || "No delay reasons in this date range.";
  svg.append(title, desc);
  const max = Math.max(1, ...stats.map((item) => item.count));
  const step = 620 / Math.max(1, stats.length);
  stats.forEach((item, index) => {
    const x = 52 + index * step;
    const height = item.count / max * 190;
    const rect = document.createElementNS(svg.namespaceURI, "rect");
    rect.setAttribute("x", String(x + 8));
    rect.setAttribute("y", String(250 - height));
    rect.setAttribute("width", String(Math.max(20, step - 16)));
    rect.setAttribute("height", String(height));
    rect.setAttribute("class", "chart-primary");
    rect.setAttribute("aria-label", `${item.reason}: ${item.count}`);
    const value = document.createElementNS(svg.namespaceURI, "text");
    value.setAttribute("x", String(x + step / 2));
    value.setAttribute("y", String(242 - height));
    value.setAttribute("text-anchor", "middle");
    value.textContent = String(item.count);
    const label = document.createElementNS(svg.namespaceURI, "text");
    label.setAttribute("x", String(x + step / 2));
    label.setAttribute("y", "274");
    label.setAttribute("text-anchor", "middle");
    label.textContent = item.reason.length > 15 ? `${item.reason.slice(0, 13)}…` : item.reason;
    svg.append(rect, value, label);
  });
  container.replaceChildren(svg);
  const summary = document.createElement("p");
  summary.className = "sr-only";
  summary.textContent = desc.textContent;
  container.append(summary);
}

export function renderDelayAnalysis(container) {
  const panel = createPanel("Delay reasons", "Counts and average days overdue when each reason was recorded. Paused SLA time is excluded.");
  const controls = document.createElement("div");
  controls.className = "report-tools";
  const startField = document.createElement("div");
  startField.className = "field";
  const startLabel = document.createElement("label");
  startLabel.htmlFor = "delay-range-start";
  startLabel.textContent = "From";
  const start = document.createElement("input");
  start.type = "date";
  start.id = startLabel.htmlFor;
  start.className = "form-control";
  startField.append(startLabel, start);
  const endField = document.createElement("div");
  endField.className = "field";
  const endLabel = document.createElement("label");
  endLabel.htmlFor = "delay-range-end";
  endLabel.textContent = "To";
  const end = document.createElement("input");
  end.type = "date";
  end.id = endLabel.htmlFor;
  end.className = "form-control";
  endField.append(endLabel, end);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "secondary-button";
  toggle.textContent = "Data table";
  toggle.setAttribute("aria-expanded", "false");
  const exportButton = document.createElement("button");
  exportButton.type = "button";
  exportButton.className = "secondary-button";
  exportButton.textContent = "Export CSV";
  controls.append(startField, endField, toggle, exportButton);
  const chart = document.createElement("div");
  chart.className = "chart-content";
  const table = document.createElement("div");
  table.className = "report-data-table";
  table.hidden = true;
  const error = document.createElement("p");
  error.className = "tool-feedback";
  error.setAttribute("role", "alert");
  error.hidden = true;
  panel.append(controls, error, chart, table);
  container.append(panel);
  let stats = [];
  function render() {
    error.hidden = true;
    try {
      stats = getDelayReasonStats(start.value, end.value);
      drawDelayChart(chart, stats);
      if (!stats.some((item) => item.count > 0)) {
        chart.append(createEmpty("No delay reasons were recorded in this date range."));
      }
      table.replaceChildren(createTable(
        ["Reason", "Records", "Average days overdue"],
        stats.map((item) => [item.reason, item.count, item.averageDaysOverdue])
      ));
      if (!stats.some((item) => item.count > 0)) {
        table.append(createEmpty("No delay reasons were recorded in this date range."));
      }
    } catch (renderError) {
      error.textContent = renderError.message || "Delay analysis could not be loaded.";
      error.hidden = false;
    }
  }
  [start, end].forEach((control) => control.addEventListener("change", render));
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(expanded));
    table.hidden = !expanded;
  });
  exportButton.addEventListener("click", () => exportCsv([
    ["Reason", "Recorded delays", "Average days overdue"],
    ...stats.map((item) => [item.reason, item.count, item.averageDaysOverdue])
  ]));
  render();
}

export function renderDelayReasonsView(container) {
  renderDelayAnalysis(container);
}
