import {
  addRootCauseNote,
  getRecurringIssueForComplaint,
  getRecurringIssues,
  getRootCauseNotes
} from "./store.js";
import { createEmpty, createLink, createPanel, createTable } from "./views/dom.js";

function makeBadge(issue) {
  const badge = document.createElement("span");
  badge.className = "status-label";
  badge.textContent = `Recurring location · ${issue.count} in 30 days`;
  badge.setAttribute("aria-label", `Recurring location: ${issue.count} complaints in 30 days`);
  return badge;
}

export function createRecurringBadge(complaintId) {
  const issue = getRecurringIssueForComplaint(complaintId);
  return issue ? makeBadge(issue) : null;
}

export function mountRecurringComplaintDetails(container, complaintId) {
  const issue = getRecurringIssueForComplaint(complaintId);
  container.replaceChildren();
  if (!issue) return;
  const panel = createPanel(
    "Recurring location",
    `${issue.count} complaints in 30 days for ${issue.location} · ${issue.category}.`
  );
  panel.classList.add("detail-panel");
  panel.append(makeBadge(issue));
  const notes = getRootCauseNotes(complaintId);
  if (notes.length) {
    const list = document.createElement("ol");
    list.className = "timeline-list";
    notes.forEach((note) => {
      const item = document.createElement("li");
      const text = document.createElement("p");
      text.textContent = note.note;
      const meta = document.createElement("time");
      meta.dateTime = note.timestamp;
      meta.textContent = `${new Date(note.timestamp).toLocaleString()} · ${note.actorId}`;
      item.append(text, meta);
      list.append(item);
    });
    panel.append(list);
  } else {
    panel.append(createEmpty("No root-cause notes have been recorded for this location."));
  }
  const form = document.createElement("form");
  form.className = "addon-form";
  const label = document.createElement("label");
  label.htmlFor = `root-cause-note-${complaintId}`;
  label.textContent = "Root cause note";
  const input = document.createElement("textarea");
  input.className = "form-control";
  input.id = label.htmlFor;
  input.rows = 3;
  input.maxLength = 2000;
  input.required = true;
  const error = document.createElement("p");
  error.className = "tool-feedback";
  error.setAttribute("role", "alert");
  error.hidden = true;
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "secondary-button";
  submit.textContent = "Save root cause note";
  form.append(label, input, error, submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.hidden = true;
    try {
      addRootCauseNote(complaintId, input.value);
      mountRecurringComplaintDetails(container, complaintId);
      window.dispatchEvent(new Event("complaint-data-refresh"));
    } catch (saveError) {
      error.textContent = saveError.message || "The note could not be saved.";
      error.hidden = false;
    }
  });
  panel.append(form);
  container.append(panel);
}

function svgNode(name, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

function renderChart(container, groups) {
  const svg = svgNode("svg", {
    class: "report-svg",
    viewBox: "0 0 720 320",
    role: "img",
    "aria-labelledby": "recurring-chart-title recurring-chart-description"
  });
  const title = svgNode("title", { id: "recurring-chart-title" });
  title.textContent = "Recurring complaints by location";
  svg.append(title);
  const description = svgNode("desc", { id: "recurring-chart-description" });
  description.textContent = groups.length
    ? groups.map((item) => `${item.location}, ${item.category}: ${item.count}`).join("; ")
    : "No recurring locations found in the last 30 days.";
  svg.append(description);
  if (!groups.length) {
    const empty = svgNode("text", { x: 360, y: 160, "text-anchor": "middle" });
    empty.textContent = "No recurring locations";
    svg.append(empty);
    container.replaceChildren(svg);
    return;
  }
  const shown = groups.slice(0, 8);
  const maximum = Math.max(...shown.map((item) => item.count));
  const step = 620 / shown.length;
  shown.forEach((item, index) => {
    const x = 50 + index * step;
    const height = item.count / maximum * 190;
    const bar = svgNode("rect", {
      x: x + 6,
      y: 250 - height,
      width: Math.max(12, step - 12),
      height,
      class: "chart-primary",
      "aria-label": `${item.location}, ${item.category}: ${item.count}`
    });
    const value = svgNode("text", {
      x: x + step / 2,
      y: 242 - height,
      "text-anchor": "middle"
    });
    value.textContent = String(item.count);
    const label = svgNode("text", {
      x: x + step / 2,
      y: 272,
      "text-anchor": "middle"
    });
    label.textContent = item.location.slice(0, 12);
    svg.append(bar, value, label);
  });
  container.replaceChildren(svg);
}

export function renderRecurringIssuesView(container) {
  const panel = createPanel("Recurring issues", "Groups of 3 or more complaints within 30 days, by category and normalized location.");
  const groups = getRecurringIssues();
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "secondary-button";
  toggle.textContent = "Data table";
  toggle.setAttribute("aria-expanded", "false");
  const chartWrap = document.createElement("div");
  chartWrap.className = "chart-content";
  const tableWrap = document.createElement("div");
  tableWrap.className = "report-data-table";
  tableWrap.hidden = true;
  toggle.addEventListener("click", () => {
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(expanded));
    tableWrap.hidden = !expanded;
  });
  const heading = panel.querySelector(".panel-heading");
  heading.append(toggle);
  renderChart(chartWrap, groups);
  panel.append(chartWrap);
  if (!groups.length) panel.append(createEmpty("No recurring locations meet the configured count and date range."));
  tableWrap.append(createTable(
    ["Location", "Category", "Count", "First complaint", "Last complaint", "Open count", "Related complaints"],
    groups.map((item) => {
      const related = document.createElement("ul");
      item.complaints.forEach((complaint) => {
        const li = document.createElement("li");
        li.append(createLink(complaint));
        related.append(li);
      });
      return [
        item.location,
        item.category,
        item.count,
        new Date(item.firstCreatedAt).toLocaleDateString(),
        new Date(item.lastCreatedAt).toLocaleDateString(),
        item.openCount,
        related
      ];
    })
  ));
  panel.append(tableWrap);
  container.append(panel);
}
