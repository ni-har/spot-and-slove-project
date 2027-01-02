import { getComplaints, getSlaComplianceReport } from "../store.js";
import { createEmpty, createPanel, createTable } from "./dom.js";

const ranges = [
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["90d", "Last 90 days"],
  ["all", "All time"]
];

const groupings = [
  ["category", "Category"],
  ["priority", "Priority"],
  ["status", "Status at resolution"],
  ["officer", "Assigned officer"],
  ["week", "Week"],
  ["month", "Month"],
  ["location", "Location"]
];

function createField(labelText, id, control) {
  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = labelText;
  control.id = id;
  control.className = "form-control";
  field.append(label, control);
  return field;
}

function createSummaryCards(summary) {
  const cards = document.createElement("section");
  cards.className = "stats-grid report-stats";
  cards.setAttribute("aria-label", "SLA compliance summary");
  [
    ["Overall compliance", `${summary.compliancePercent}%`],
    ["Total resolved", summary.totalResolved],
    ["Breached", summary.breached],
    ["Average days to resolve", summary.averageDaysToResolve]
  ].forEach(([labelText, valueText]) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = labelText;
    const value = document.createElement("strong");
    value.className = "stat-value";
    value.textContent = String(valueText);
    card.append(label, value);
    cards.append(card);
  });
  return cards;
}

function drawComplianceChart(container, report) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("class", "report-svg");
  svg.setAttribute("viewBox", "0 0 720 320");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-labelledby", "sla-chart-title sla-chart-description");
  const title = document.createElementNS(namespace, "title");
  title.id = "sla-chart-title";
  title.textContent = "SLA compliance by selected grouping";
  const description = document.createElementNS(namespace, "desc");
  description.id = "sla-chart-description";
  description.textContent = report.groups.map((group) => (
    `${group.group}: ${group.compliancePercent}% compliance, ${group.totalResolved} resolved`
  )).join("; ") || "No resolved complaints in this selection.";
  svg.append(title, description);

  const baseline = document.createElementNS(namespace, "line");
  baseline.setAttribute("x1", "44");
  baseline.setAttribute("x2", "680");
  baseline.setAttribute("y1", "250");
  baseline.setAttribute("y2", "250");
  baseline.setAttribute("class", "chart-axis");
  svg.append(baseline);

  const targetY = 250 - report.targetPercent / 100 * 190;
  const targetLine = document.createElementNS(namespace, "line");
  targetLine.setAttribute("x1", "44");
  targetLine.setAttribute("x2", "680");
  targetLine.setAttribute("y1", String(targetY));
  targetLine.setAttribute("y2", String(targetY));
  targetLine.setAttribute("class", "chart-gridline");
  svg.append(targetLine);
  const targetText = document.createElementNS(namespace, "text");
  targetText.setAttribute("x", "680");
  targetText.setAttribute("y", String(targetY - 5));
  targetText.setAttribute("text-anchor", "end");
  targetText.textContent = `Target ${report.targetPercent}%`;
  svg.append(targetText);

  const step = 620 / Math.max(1, report.groups.length);
  report.groups.forEach((group, index) => {
    const x = 52 + index * step;
    const height = group.compliancePercent / 100 * 190;
    const bar = document.createElementNS(namespace, "rect");
    bar.setAttribute("x", String(x + Math.min(8, step / 6)));
    bar.setAttribute("y", String(250 - height));
    bar.setAttribute("width", String(Math.max(2, step - Math.min(16, step / 3))));
    bar.setAttribute("height", String(height));
    bar.setAttribute("class", "chart-primary");
    bar.setAttribute("aria-label", `${group.group}: ${group.compliancePercent}%`);
    const value = document.createElementNS(namespace, "text");
    value.setAttribute("x", String(x + step / 2));
    value.setAttribute("y", String(Math.max(48, 242 - height)));
    value.setAttribute("text-anchor", "middle");
    value.textContent = `${group.compliancePercent}%`;
    const label = document.createElementNS(namespace, "text");
    label.setAttribute("x", String(x + step / 2));
    label.setAttribute("y", "274");
    label.setAttribute("text-anchor", "middle");
    label.textContent = group.group.length > 13 ? `${group.group.slice(0, 11)}…` : group.group;
    svg.append(bar, value, label);
  });
  container.replaceChildren(svg);
  const textSummary = document.createElement("p");
  textSummary.className = "sr-only";
  textSummary.textContent = description.textContent;
  container.append(textSummary);
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
}

function downloadCsv(report) {
  const rows = [
    ["Group", "Total resolved", "Within target", "Breached", "Compliance percent", "Compliance label", "Average days to resolve", "Paused days"],
    ...report.groups.map((group) => [
      group.group,
      group.totalResolved,
      group.withinTarget,
      group.breached,
      group.compliancePercent,
      group.targetLabel,
      group.averageDaysToResolve,
      group.pausedDays
    ])
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sla-compliance.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderSlaCompliance(container) {
  const panel = createPanel(
    "SLA compliance",
    "Resolved complaints compared with their adjusted SLA target. Time in Needs information is excluded."
  );
  const filters = document.createElement("div");
  filters.className = "queue-controls";
  const fieldsGrid = document.createElement("div");
  fieldsGrid.className = "filter-grid";

  const range = document.createElement("select");
  range.setAttribute("aria-label", "Date range");
  ranges.forEach(([value, label]) => range.add(new Option(label, value)));

  const categories = new Map();
  getComplaints().forEach((complaint) => categories.set(complaint.categoryId, complaint.category));
  const category = document.createElement("select");
  category.setAttribute("aria-label", "Category");
  category.add(new Option("All assigned categories", ""));
  [...categories.entries()].sort((left, right) => left[1].localeCompare(right[1]))
    .forEach(([id, name]) => category.add(new Option(name, id)));

  const priority = document.createElement("select");
  priority.setAttribute("aria-label", "Priority");
  [
    ["", "All priorities"],
    ["low", "Low"],
    ["normal", "Normal"],
    ["high", "High"]
  ].forEach(([value, label]) => priority.add(new Option(label, value)));

  const groupBy = document.createElement("select");
  groupBy.setAttribute("aria-label", "Group by");
  groupings.forEach(([value, label]) => groupBy.add(new Option(label, value)));

  const fields = [
    createField("Date range", "sla-range", range),
    createField("Category", "sla-category", category),
    createField("Priority", "sla-priority", priority),
    createField("Group by", "sla-group-by", groupBy)
  ];
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "secondary-button";
  toggle.textContent = "Data table";
  toggle.setAttribute("aria-expanded", "false");
  const exportButton = document.createElement("button");
  exportButton.type = "button";
  exportButton.className = "secondary-button";
  exportButton.textContent = "Export CSV";
  fieldsGrid.append(...fields);
  const actions = document.createElement("div");
  actions.className = "filter-footer";
  actions.append(toggle, exportButton);
  filters.append(fieldsGrid, actions);

  const targetNote = document.createElement("p");
  targetNote.className = "stat-comparison";
  const error = document.createElement("p");
  error.className = "tool-feedback";
  error.setAttribute("role", "alert");
  error.hidden = true;
  const chart = document.createElement("div");
  chart.className = "chart-content";
  const table = document.createElement("div");
  table.className = "report-data-table";
  table.hidden = true;
  panel.append(filters, targetNote, error, chart, table);

  const report = getSlaComplianceReport();
  if (report.workOrderTypesExist) {
    groupBy.add(new Option("Work order type", "workOrderType"));
  }
  let currentReport = report;
  let summaryCards = createSummaryCards(report.summary);
  container.append(summaryCards, panel);

  function render() {
    error.hidden = true;
    try {
      currentReport = getSlaComplianceReport({
        range: range.value,
        categoryId: category.value,
        priority: priority.value,
        groupBy: groupBy.value
      });
      exportButton.disabled = false;
      const nextSummary = createSummaryCards(currentReport.summary);
      summaryCards.replaceWith(nextSummary);
      summaryCards = nextSummary;
      targetNote.textContent = `Compliance target: ${currentReport.targetPercent}%. Paused days are reported separately and excluded from the target timer.`;
      drawComplianceChart(chart, currentReport);
      if (!currentReport.groups.length) {
        chart.append(createEmpty("No resolved complaints match these filters."));
      }
      table.replaceChildren(createTable(
        ["Group", "Total resolved", "Within target", "Breached", "Compliance %", "Average days to resolve", "Paused days"],
        currentReport.groups.map((group) => [
          group.group,
          group.totalResolved,
          group.withinTarget,
          group.breached,
          `${group.compliancePercent}% — ${group.targetLabel}`,
          group.averageDaysToResolve,
          group.pausedDays
        ])
      ));
      if (!currentReport.groups.length) {
        table.append(createEmpty("No resolved complaints match these filters."));
      }
    } catch (renderError) {
      exportButton.disabled = true;
      error.textContent = renderError.message || "SLA compliance could not be loaded.";
      error.hidden = false;
    }
  }

  [range, category, priority, groupBy].forEach((control) => control.addEventListener("change", render));
  toggle.addEventListener("click", () => {
    const showTable = table.hidden;
    table.hidden = !showTable;
    chart.hidden = showTable;
    toggle.setAttribute("aria-expanded", String(showTable));
    toggle.textContent = showTable ? "Chart" : "Data table";
  });
  exportButton.addEventListener("click", () => downloadCsv(currentReport));
  render();
}
