import { getTodayPlan } from "./store.js";

function renderList(parent, title, items, linkBuilder) {
  const section = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = `${title} (${items.length})`;
  section.append(heading);
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Nothing scheduled.";
    section.append(empty);
  } else {
    const list = document.createElement("ul");
    items.forEach((item) => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = linkBuilder(item);
      link.textContent = `${item.reference} — ${item.title}`;
      row.append(link);
      list.append(row);
    });
    section.append(list);
  }
  parent.append(section);
}

function renderPlan() {
  const container = document.getElementById("today-plan-content");
  if (!container) return;
  try {
    const plan = getTodayPlan();
    container.replaceChildren();
    renderList(container, "Due today", plan.dueToday, () => "/officer/complaint-status.html?tab=overdue");
    renderList(container, "Follow-ups", plan.followUps, (item) => `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`);
    renderList(container, "Waiting for resident reply", plan.waitingForResident, (item) => `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`);
    renderList(container, "Visits today", plan.visits.map((visit) => visit.complaint), (item) => `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`);
  } catch (error) {
    container.textContent = error.message || "Today's plan could not be loaded.";
  }
}

renderPlan();
window.addEventListener("storage", renderPlan);
