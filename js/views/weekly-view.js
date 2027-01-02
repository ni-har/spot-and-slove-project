import { getComplaints, getEscalations, getSlaDueAt, getStats } from "../store.js";
import { createPanel, createTable } from "./dom.js";

export function renderWeekly(container) {
  const weekStart = Date.now() - 7 * 86400000;
  const complaints = getComplaints();
  const thisWeek = complaints.filter((item) => Date.parse(item.createdAt) >= weekStart);
  const stats = getStats();
  const byCategory = new Map();
  thisWeek.forEach((item) => byCategory.set(item.category, (byCategory.get(item.category) || 0) + 1));
  const topCategories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const overdue = complaints.filter((item) => item.status !== "Needs information"
    && !["Resolved", "Closed", "Rejected", "Duplicate"].includes(item.status)
    && getSlaDueAt(item) !== null
    && getSlaDueAt(item) < Date.now()).length;
  const escalations = getEscalations().length;
  const panel = createPanel("Weekly summary", "A summary of scoped demo records; figures are not service-performance claims.");
  panel.append(createTable(["Measure", "This week"], [
    ["New complaints", thisWeek.length],
    ["Resolved", stats.resolvedThisWeek],
    ["Overdue open", overdue],
    ["Open escalations", escalations],
    ["Top categories", topCategories.map(([name, count]) => `${name} (${count})`).join("; ") || "No data"]
  ]));
  const print = document.createElement("button");
  print.type = "button";
  print.className = "secondary-button";
  print.textContent = "Print weekly summary";
  print.addEventListener("click", () => window.print());
  panel.append(print);
  container.append(panel);
}
