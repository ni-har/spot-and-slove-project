import {
  getCategories,
  getNotifications,
  getReportStats,
  requireOfficer
} from "./store.js";
import { renderDelayAnalysis } from "./delay-reasons.js";

const officer = requireOfficer();
const reportError = document.getElementById("report-error");
let report;

const categoryColors = ["chart-primary", "chart-secondary"];
const statusColors = {
  "Submitted": "status-blue",
  "Under review": "status-navy",
  "Assigned": "status-muted",
  "In progress": "status-teal",
  "Needs information": "status-amber",
  "Resolved": "status-teal",
  "Closed": "status-navy",
  "Rejected": "status-muted",
  "Duplicate": "status-overdue",
  "Reopened": "status-blue"
};
const statusToken = {
  "Submitted": "var(--color-blue)",
  "Under review": "var(--color-navy)",
  "Assigned": "var(--color-muted)",
  "In progress": "var(--color-teal)",
  "Needs information": "var(--color-amber)",
  "Resolved": "var(--color-teal)",
  "Closed": "var(--color-navy)",
  "Rejected": "var(--color-muted)",
  "Duplicate": "var(--color-overdue)",
  "Reopened": "var(--color-blue)"
};

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  return element;
}

function textNode(x, y, text, attributes = {}) {
  const node = svgElement("text", { x, y, ...attributes });
  node.textContent = text;
  return node;
}

function buildSvg(container, id, title, description, draw) {
  container.replaceChildren();
  const svg = svgElement("svg", {
    class: "report-svg",
    viewBox: "0 0 720 320",
    role: "img",
    "aria-labelledby": `${id}-title ${id}-description`,
    preserveAspectRatio: "xMidYMid meet"
  });
  const svgTitle = svgElement("title", { id: `${id}-title` });
  svgTitle.textContent = title;
  const svgDescription = svgElement("desc", { id: `${id}-description` });
  svgDescription.textContent = description;
  svg.append(svgTitle, svgDescription);
  draw(svg);
  container.append(svg);
  const summary = document.createElement("p");
  summary.className = "sr-only";
  summary.id = `${id}-summary`;
  summary.textContent = description;
  container.append(summary);
  svg.setAttribute("aria-describedby", summary.id);
  return svg;
}

function addAxis(svg, max, plot, tickCount = 4) {
  const divisions = Math.max(1, Math.min(tickCount, max));
  for (let index = 0; index <= divisions; index += 1) {
    const value = Math.round(max * index / divisions);
    const y = plot.bottom - (plot.bottom - plot.top) * index / divisions;
    svg.append(
      svgElement("line", {
        x1: plot.left,
        y1: y,
        x2: plot.right,
        y2: y,
        class: index === 0 ? "chart-axis" : "chart-gridline"
      }),
      textNode(plot.left - 10, y + 4, String(value), { "text-anchor": "end" })
    );
  }
}

function drawCategoryChart() {
  const entries = report.categoryCounts;
  const max = Math.max(1, ...entries.map((item) => item.count));
  const plot = { left: 60, right: 690, top: 34, bottom: 238 };
  const labels = ["Roads", "Water", "Waste", "Lighting", "Safety"];
  const svg = buildSvg(
    document.getElementById("category-chart"),
    "category-chart-svg",
    "Complaints by category",
    entries.length
      ? entries.map((item) => `${item.category}: ${item.count}`).join("; ")
      : "No complaints were recorded in the selected date range.",
    (chart) => {
      addAxis(chart, max, plot);
      chart.append(
        textNode(plot.left, 22, "Complaints"),
        textNode((plot.left + plot.right) / 2, 300, "Category", { "text-anchor": "middle" })
      );
      if (entries.length === 0) {
        chart.append(textNode(360, 150, "No data in this date range", { "text-anchor": "middle" }));
        return;
      }
      const step = (plot.right - plot.left) / entries.length;
      const width = Math.min(64, step * 0.58);
      entries.forEach((entry, index) => {
        const height = entry.count / max * (plot.bottom - plot.top);
        const x = plot.left + step * index + (step - width) / 2;
        const y = plot.bottom - height;
        const rect = svgElement("rect", {
          x, y, width, height: Math.max(0, height),
          rx: 4,
          class: categoryColors[index % categoryColors.length],
          "aria-label": `${entry.category}: ${entry.count} complaints`
        });
        const titleNode = svgElement("title");
        titleNode.textContent = `${entry.category}: ${entry.count}`;
        rect.append(titleNode);
        chart.append(rect);
        chart.append(textNode(x + width / 2, y - 6, String(entry.count), { "text-anchor": "middle" }));
        chart.append(textNode(
          x + width / 2,
          plot.bottom + 22,
          labels[index] || entry.category,
          { "text-anchor": "middle" }
        ));
      });
    }
  );
  document.getElementById("category-chart-summary").textContent = entries.length
    ? `${entries.reduce((total, entry) => total + entry.count, 0)} complaints across ${entries.length} assigned categories.`
    : "No complaints in the selected date range.";
  renderDataTable(
    "category-data-table",
    "Complaints by category data",
    ["Category", "Complaints"],
    entries.map((item) => [item.category, item.count])
  );
  return svg;
}

function drawWeeklyChart() {
  const allWeeks = report.weeklyCounts;
  const weeks = allWeeks.slice(-10);
  const max = Math.max(1, ...weeks.flatMap((week) => [week.newCount, week.resolvedCount]));
  const plot = { left: 60, right: 690, top: 34, bottom: 238 };
  buildSvg(
    document.getElementById("weekly-chart"),
    "weekly-chart-svg",
    "New versus resolved per week",
    weeks.length
      ? weeks.map((item) => `${item.week}: ${item.newCount} new, ${item.resolvedCount} resolved`).join("; ")
      : "No weekly complaint activity was recorded.",
    (svg) => {
      addAxis(svg, max, plot);
      svg.append(
        textNode(plot.left, 22, "Complaints"),
        textNode((plot.left + plot.right) / 2, 300, "Week starting", { "text-anchor": "middle" })
      );
      if (weeks.length === 0) {
        svg.append(textNode(360, 150, "No data in this date range", { "text-anchor": "middle" }));
        return;
      }
      const step = (plot.right - plot.left) / weeks.length;
      const barWidth = Math.min(18, step * 0.27);
      weeks.forEach((week, index) => {
        const x = plot.left + step * index + step / 2;
        const newHeight = week.newCount / max * (plot.bottom - plot.top);
        const resolvedHeight = week.resolvedCount / max * (plot.bottom - plot.top);
        svg.append(
          svgElement("rect", {
            x: x - barWidth - 2,
            y: plot.bottom - newHeight,
            width: barWidth,
            height: newHeight,
            rx: 3,
            class: "chart-primary",
            "aria-label": `${week.label}: ${week.newCount} new complaints`
          }),
          svgElement("rect", {
            x: x + 2,
            y: plot.bottom - resolvedHeight,
            width: barWidth,
            height: resolvedHeight,
            rx: 3,
            class: "chart-secondary",
            "aria-label": `${week.label}: ${week.resolvedCount} resolved complaints`
          })
        );
        if (index % Math.max(1, Math.ceil(weeks.length / 6)) === 0 || index === weeks.length - 1) {
          svg.append(textNode(x, plot.bottom + 22, week.label, { "text-anchor": "middle" }));
        }
      });
    }
  );
  const legend = document.createElement("div");
  legend.className = "chart-legend";
  legend.append(makeLegend("New", "legend-swatch"), makeLegend("Resolved", "legend-swatch secondary"));
  document.getElementById("weekly-chart").append(legend);
  document.getElementById("weekly-chart-summary").textContent = weeks.length
    ? `${weeks.length} displayed weeks; ${allWeeks.reduce((total, week) => total + week.newCount, 0)} new and ${allWeeks.reduce((total, week) => total + week.resolvedCount, 0)} resolved in the selected range.`
    : "No weekly complaint activity in this range.";
  renderDataTable(
    "weekly-data-table",
    "New versus resolved per week data",
    ["Week starting", "New", "Resolved"],
    allWeeks.map((item) => [item.week, item.newCount, item.resolvedCount])
  );
}

function makeLegend(label, className) {
  const item = document.createElement("span");
  item.className = "legend-item";
  const swatch = document.createElement("span");
  swatch.className = className;
  swatch.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = label;
  item.append(swatch, text);
  return item;
}

function drawStatusChart() {
  const entries = report.statusCounts;
  const total = entries.reduce((sum, item) => sum + item.count, 0);
  buildSvg(
    document.getElementById("status-chart"),
    "status-chart-svg",
    "Status breakdown",
    entries.length
      ? entries.map((item) => `${item.status}: ${item.count}`).join("; ")
      : "No complaints were recorded in the selected date range.",
    (svg) => {
      svg.append(
        textNode(40, 48, "Complaints"),
        svgElement("line", { x1: 40, y1: 60, x2: 680, y2: 60, class: "chart-axis" })
      );
      if (total === 0) {
        svg.append(textNode(360, 150, "No data in this date range", { "text-anchor": "middle" }));
        return;
      }
      let x = 40;
      const width = 640;
      entries.forEach((entry) => {
        const segmentWidth = width * entry.count / total;
        const rect = svgElement("rect", {
          x,
          y: 92,
          width: segmentWidth,
          height: 64,
          class: statusColors[entry.status] || "status-muted",
          style: `fill: ${statusToken[entry.status] || "var(--color-muted)"}`,
          "aria-label": `${entry.status}: ${entry.count}`
        });
        const titleNode = svgElement("title");
        titleNode.textContent = `${entry.status}: ${entry.count}`;
        rect.append(titleNode);
        svg.append(rect);
        if (segmentWidth > 44) {
          svg.append(textNode(x + segmentWidth / 2, 130, String(entry.count), {
            "text-anchor": "middle",
            style: "fill: var(--color-white)"
          }));
        }
        x += segmentWidth;
      });
      svg.append(textNode(40, 190, `${total} complaints in selected period`));
    }
  );
  const legend = document.createElement("div");
  legend.className = "chart-legend";
  entries.forEach((entry) => {
    const item = document.createElement("span");
    item.className = "legend-item";
    const swatch = document.createElement("span");
    swatch.className = `legend-swatch ${statusColors[entry.status] || "status-muted"}`;
    swatch.style.background = statusToken[entry.status] || "var(--color-muted)";
    swatch.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = `${entry.status}: ${entry.count}`;
    item.append(swatch, text);
    legend.append(item);
  });
  document.getElementById("status-chart").append(legend);
  document.getElementById("status-chart-summary").textContent = total
    ? `${total} complaints across ${entries.length} current statuses.`
    : "No complaints in the selected date range.";
  renderDataTable(
    "status-data-table",
    "Status breakdown data",
    ["Status", "Complaints"],
    entries.map((item) => [item.status, item.count])
  );
}

function renderDataTable(containerId, caption, headers, rows) {
  const container = document.getElementById(containerId);
  container.replaceChildren();
  const table = document.createElement("table");
  table.className = "queue-table";
  const captionElement = document.createElement("caption");
  captionElement.className = "sr-only";
  captionElement.textContent = caption;
  table.append(captionElement);
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headers.forEach((value) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = value;
    headerRow.append(th);
  });
  thead.append(headerRow);
  table.append(thead);
  const tbody = document.createElement("tbody");
  rows.forEach((values) => {
    const row = document.createElement("tr");
    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.append(cell);
    });
    tbody.append(row);
  });
  if (rows.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = headers.length;
    cell.textContent = "No data in this date range.";
    row.append(cell);
    tbody.append(row);
  }
  table.append(tbody);
  container.append(table);
}

function formatAverage(hours) {
  if (hours === null) {
    return "No resolved cases";
  }
  return hours >= 24
    ? `${(hours / 24).toFixed(1)} days`
    : `${hours.toFixed(1)} hours`;
}

function renderOldest() {
  const tbody = document.getElementById("oldest-rows");
  const empty = document.getElementById("oldest-empty");
  tbody.replaceChildren();
  empty.hidden = report.oldestOpen.length > 0;
  report.oldestOpen.forEach((complaint) => {
    const row = document.createElement("tr");
    const days = Math.max(0, Math.floor((Date.now() - Date.parse(complaint.createdAt)) / 86400000));
    const values = [
      complaint.reference,
      complaint.title,
      complaint.category,
      complaint.status,
      `${days} day${days === 1 ? "" : "s"}`
    ];
    values.forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (index === 0 || index === 1) {
        const link = document.createElement("a");
        link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(complaint.id)}`;
        link.textContent = value;
        cell.replaceChildren(link);
      }
      row.append(cell);
    });
    tbody.append(row);
  });
}

function exportCsv() {
  const lines = [
    ["Metric", "Value"],
    ["Range", report.range],
    ["Total complaints", report.totalComplaints],
    ["Average resolution hours", report.averageResolutionHours === null ? "" : report.averageResolutionHours.toFixed(2)],
    ["Resolution rate percent", report.resolutionRate.toFixed(2)],
    ["Reopen rate percent", report.reopenRate.toFixed(2)],
    ["Overdue count", report.overdueCount],
    ...report.categoryCounts.map((item) => [`Category: ${item.category}`, item.count]),
    ...report.weeklyCounts.flatMap((item) => [
      [`New week starting ${item.week}`, item.newCount],
      [`Resolved week starting ${item.week}`, item.resolvedCount]
    ]),
    ...report.statusCounts.map((item) => [`Status: ${item.status}`, item.count])
  ];
  const csv = lines
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = `spot-and-solve-report-${report.range}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function renderReport() {
  if (!officer) {
    return;
  }
  try {
    report = getReportStats(document.getElementById("report-range").value);
    document.getElementById("report-total").textContent = String(report.totalComplaints);
    document.getElementById("report-average").textContent = formatAverage(report.averageResolutionHours);
    document.getElementById("report-resolution-rate").textContent = `${report.resolutionRate.toFixed(1)}%`;
    document.getElementById("report-reopen-rate").textContent = `${report.reopenRate.toFixed(1)}%`;
    document.getElementById("report-overdue").textContent = String(report.overdueCount);
    drawCategoryChart();
    drawWeeklyChart();
    drawStatusChart();
    renderOldest();
    reportError.hidden = true;
  } catch {
    reportError.textContent = "Report data could not be loaded. Reset demo data and try again.";
    reportError.hidden = false;
  }
}

function updateHeader() {
  const categories = getCategories()
    .filter((category) => officer.assignedCategoryIds.includes(category.id))
    .map((category) => category.name);
  document.getElementById("profile-name").textContent = officer.displayName;
  document.getElementById("profile-categories").textContent = categories.join(", ");
  const count = getNotifications().length;
  const notificationCount = document.getElementById("notification-count");
  notificationCount.textContent = String(count);
  notificationCount.hidden = count === 0;
  document.getElementById("notification-button").setAttribute(
    "aria-label",
    `Notifications, ${count} unread`
  );
}

document.getElementById("report-range").addEventListener("change", renderReport);
document.getElementById("report-export").addEventListener("click", exportCsv);
document.querySelectorAll(".chart-table-toggle").forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.getElementById(button.getAttribute("aria-controls"));
    const expanded = button.getAttribute("aria-expanded") === "true";
    button.setAttribute("aria-expanded", String(!expanded));
    target.hidden = expanded;
  });
});
document.getElementById("global-search").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.getElementById("global-search-input").value.trim();
  window.location.assign(`/officer/app.html#search?q=${encodeURIComponent(query)}`);
});

if (officer) {
  updateHeader();
  renderReport();
  renderDelayAnalysis(document.getElementById("delay-analysis-content"));
}
