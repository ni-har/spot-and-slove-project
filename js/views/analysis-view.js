import { getReportStats } from "../store.js";
import { createLink } from "./dom.js";
import { renderDelayAnalysis } from "../delay-reasons.js";

export function renderAnalysis(container) {
  const stats = getReportStats("all");
  const cards = document.createElement("section");
  cards.className = "stats-grid report-stats";
  [
    ["Total complaints", stats.totalComplaints],
    ["Average resolution hours", stats.averageResolutionHours === null ? "No data" : stats.averageResolutionHours.toFixed(1)],
    ["Resolution rate", `${stats.resolutionRate.toFixed(1)}%`],
    ["Reopen rate", `${stats.reopenRate.toFixed(1)}%`],
    ["Overdue", stats.overdueCount]
  ].forEach(([label, value]) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    const title = document.createElement("span");
    title.className = "stat-label";
    title.textContent = label;
    const number = document.createElement("strong");
    number.className = "stat-value";
    number.textContent = String(value);
    card.append(title, number);
    cards.append(card);
  });
  container.append(cards);
  const links = document.createElement("section");
  links.className = "dashboard-panel view-links";
  links.innerHTML = "<div class=\"panel-heading\"><div><h2>Analysis views</h2><p>Calculated from complaints in your assigned categories.</p></div></div>";
  [
    ["SLA compliance", "#sla"],
    ["Busiest days", "#busiest"],
    ["Delay reasons", "#delays"],
    ["Recurring issues", "#recurring"],
    ["Work orders", "#work-orders"],
    ["Reports centre", "#reports"],
    ["Weekly summary", "#weekly"]
  ].forEach(([label, href]) => {
    const link = document.createElement("a");
    link.className = "secondary-button";
    link.href = href;
    link.textContent = label;
    links.append(link);
  });
  container.append(links);
  const oldest = document.createElement("section");
  oldest.className = "dashboard-panel";
  oldest.innerHTML = "<div class=\"panel-heading\"><div><h2>Oldest open cases</h2><p>Open complaints in this report.</p></div></div>";
  const list = document.createElement("ul");
  stats.oldestOpen.forEach((item) => {
    const li = document.createElement("li");
    li.append(createLink(item));
    list.append(li);
  });
  oldest.append(list);
  container.append(oldest);
  renderDelayAnalysis(container);
}
