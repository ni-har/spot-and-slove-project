import { getComplaints } from "../store.js";
import { createPanel, createTable } from "./dom.js";

export function renderBusiestDays(container) {
  const counts = Array.from({ length: 7 }, () => Array(24).fill(0));
  getComplaints().forEach((complaint) => complaint.status_events.forEach((event) => {
    const date = new Date(event.timestamp);
    if (Number.isFinite(date.getTime())) counts[date.getDay()][date.getHours()] += 1;
  }));
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const panel = createPanel("Busiest days", "Status events by weekday and hour in the scoped demo data.");
  const max = Math.max(0, ...counts.flat());
  const table = createTable(["Weekday", ...Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`)],
    days.map((day, index) => [day, ...counts[index]]));
  table.querySelectorAll("tbody tr").forEach((row, dayIndex) => {
    [...row.children].slice(1).forEach((cell, hour) => {
      const value = counts[dayIndex][hour];
      if (!value) return;
      cell.classList.add("heat-cell");
      cell.dataset.level = value <= max / 3 ? "low" : value <= max * 2 / 3 ? "medium" : "high";
      cell.setAttribute("aria-label", `${days[dayIndex]} ${String(hour).padStart(2, "0")}:00, ${value} status events`);
    });
  });
  const peak = counts.flatMap((hours, day) => hours.map((count, hour) => ({ count, day, hour })))
    .sort((left, right) => right.count - left.count)[0];
  const summary = document.createElement("p");
  summary.className = "chart-summary";
  summary.textContent = peak?.count
    ? `Peak activity: ${days[peak.day]} at ${String(peak.hour).padStart(2, "0")}:00, ${peak.count} status events.`
    : "No status events are available in the selected data.";
  panel.append(summary, table);
  container.append(panel);
}
