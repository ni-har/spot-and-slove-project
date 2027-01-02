import { requireOfficer } from "./store.js";
import { renderDashboard } from "./views/dashboard-view.js";
import { renderQueue } from "./views/queue-view.js";
import { renderAnalysis } from "./views/analysis-view.js";
import { renderToday } from "./views/today-view.js";
import { renderHandover } from "./views/handover-view.js";
import { renderReports } from "./views/reports-view.js";
import { renderWeekly } from "./views/weekly-view.js";
import { renderNotifications } from "./views/notifications-view.js";
import { renderHelp } from "./views/help-view.js";
import { renderSlaCompliance } from "./views/sla-view.js";
import { renderBusiestDays } from "./views/busiest-days-view.js";
import { renderSearch } from "./views/search-view.js";
import { dismissAnnouncement } from "./store.js";
import { renderWorkOrdersView } from "./work-orders.js";
import { renderRecurringIssuesView } from "./recurring-issues.js";
import { renderDelayReasonsView } from "./delay-reasons.js";

const routes = {
  dashboard: ["Dashboard", renderDashboard],
  complaints: ["Complaint status", renderQueue],
  analysis: ["Report analysis", renderAnalysis],
  today: ["Today's plan", renderToday],
  handover: ["Shift handover", renderHandover],
  reports: ["Reports centre", renderReports],
  weekly: ["Weekly summary", renderWeekly],
  notifications: ["Notifications", renderNotifications],
  help: ["Help and shortcuts", renderHelp],
  sla: ["SLA compliance", renderSlaCompliance],
  busiest: ["Busiest days", renderBusiestDays],
  search: ["Search results", renderSearch],
  "work-orders": ["Work orders", renderWorkOrdersView],
  recurring: ["Recurring issues", renderRecurringIssuesView],
  delays: ["Delay reasons", renderDelayReasonsView]
};

async function renderRoute() {
  if (!requireOfficer()) return;
  const key = window.location.hash.slice(1).split("?")[0] || "dashboard";
  if (key === "aging" || key === "reopens") {
    window.location.hash = "#dashboard";
    return;
  }
  const [title, render] = routes[key] || routes.dashboard;
  const container = document.getElementById("app-view");
  document.title = `${title} | Spot and Solve`;
  document.querySelectorAll("[data-route]").forEach((link) => {
    if (link.dataset.route === key) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  container.replaceChildren();
  const heading = document.createElement("div");
  heading.className = "page-heading";
  const h1 = document.createElement("h1");
  h1.id = "page-title";
  h1.textContent = title;
  const updated = document.createElement("span");
  updated.className = "demo-note";
  updated.textContent = `Last updated ${new Date().toLocaleTimeString()}`;
  if (key !== "dashboard") {
    const breadcrumb = document.createElement("nav");
    breadcrumb.className = "breadcrumbs";
    breadcrumb.setAttribute("aria-label", "Breadcrumb");
    const home = document.createElement("a");
    home.href = "#dashboard";
    home.textContent = "Dashboard";
    const separator = document.createElement("span");
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = " / ";
    const current = document.createElement("span");
    current.textContent = title;
    breadcrumb.append(home, separator, current);
    container.append(breadcrumb);
  }
  heading.append(h1, updated);
  container.append(heading);
  const skeleton = document.createElement("div");
  skeleton.className = "view-skeleton";
  skeleton.setAttribute("role", "status");
  const loadingText = document.createElement("span");
  loadingText.className = "sr-only";
  loadingText.textContent = "Loading view";
  skeleton.append(loadingText);
  for (let index = 0; index < 3; index += 1) {
    const line = document.createElement("span");
    line.className = index === 0 ? "skeleton-line skeleton-heading" : "skeleton-line";
    skeleton.append(line);
  }
  container.append(skeleton);
  try {
    await render(container, key);
    skeleton.remove();
  } catch (error) {
    skeleton.remove();
    const message = document.createElement("p");
    message.className = "error-state";
    message.setAttribute("role", "alert");
    message.textContent = error.message || "This view could not be loaded.";
    container.append(message);
  }
  container.focus({ preventScroll: true });
}

window.addEventListener("hashchange", renderRoute);
window.addEventListener("complaint-data-refresh", () => {
  if (window.location.pathname.endsWith("/app.html")) renderRoute();
});
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderRoute, { once: true });
} else {
  renderRoute();
}

document.getElementById("global-search")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.getElementById("global-search-input").value.trim();
  window.location.hash = `search?q=${encodeURIComponent(query)}`;
});

document.addEventListener("click", (event) => {
  const dismiss = event.target.closest("[data-dismiss-announcement]");
  if (!dismiss) return;
  try {
    dismissAnnouncement(dismiss.dataset.dismissAnnouncement);
    dismiss.closest(".announcement-banner")?.remove();
  } catch (error) {
    document.getElementById("global-live-region").textContent = error.message;
  }
});
