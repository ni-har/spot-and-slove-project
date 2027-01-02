import { getComplaints, getSlaDueAt } from "../store.js";
import { createPanel, createTable } from "./dom.js";

export function renderReports(container) {
  const panel = createPanel("Reports centre", "Filter scoped demo records, preview results, and export or print a privacy-safe summary.");
  const controls = document.createElement("div");
  controls.className = "report-tools";
  const range = document.createElement("select");
  range.className = "form-control";
  range.setAttribute("aria-label", "Date range");
  [["7", "Last 7 days"], ["30", "Last 30 days"], ["all", "All time"]].forEach(([value, label]) => range.add(new Option(label, value)));
  const category = document.createElement("select");
  category.className = "form-control";
  category.setAttribute("aria-label", "Category");
  category.add(new Option("All assigned categories", ""));
  [...new Map(getComplaints().map((item) => [item.categoryId, item.category])).entries()]
    .forEach(([id, name]) => category.add(new Option(name, id)));
  const exportButton = document.createElement("button");
  exportButton.className = "secondary-button";
  exportButton.type = "button";
  exportButton.textContent = "Export CSV";
  const printButton = document.createElement("button");
  printButton.className = "secondary-button";
  printButton.type = "button";
  printButton.textContent = "Print summary";
  controls.append(range, category, exportButton, printButton);
  panel.append(controls);
  const output = document.createElement("div");
  panel.append(output);
  let rows = [];
  function update() {
    const cutoff = range.value === "all" ? 0 : Date.now() - Number(range.value) * 86400000;
    rows = getComplaints().filter((item) => (
      (!category.value || item.categoryId === category.value) && Date.parse(item.createdAt) >= cutoff
    ));
    output.replaceChildren(createTable(
      ["Reference", "Complaint", "Category", "Status", "Priority", "SLA"],
      rows.map((item) => [
        `${item.reference} — ${item.title}`,
        item.title,
        item.category,
        item.status,
        item.priority,
        item.status === "Needs information" ? "SLA paused"
          : getSlaDueAt(item) !== null && getSlaDueAt(item) < Date.now() ? "Overdue" : "On track"
      ])
    ));
  }
  range.addEventListener("change", update);
  category.addEventListener("change", update);
  exportButton.addEventListener("click", () => {
    const lines = [["Reference", "Complaint", "Category", "Status", "Priority"],
      ...rows.map((item) => [item.reference, item.title, item.category, item.status, item.priority])];
    const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "officer-report.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  });
  printButton.addEventListener("click", () => window.print());
  container.append(panel);
  update();
}
