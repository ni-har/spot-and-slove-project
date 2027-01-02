import {
  getCategories,
  getComplaints,
  getNotifications,
  getQueuePreview,
  requireOfficer,
  getStats,
  getSlaDueAt,
  getOverdueWithoutDelayReasonCount
} from "./store.js";

const queueBody = document.getElementById("queue-body");
const queueEmpty = document.getElementById("queue-empty");
const dashboardError = document.getElementById("dashboard-error");
const officer = requireOfficer();
let dashboardData;
const statElements = {
  new: document.getElementById("stat-new"),
  assignedToMe: document.getElementById("stat-assigned"),
  inProgress: document.getElementById("stat-in-progress"),
  overdue: document.getElementById("stat-overdue"),
  resolvedThisWeek: document.getElementById("stat-resolved")
};
function statusClass(status) {
  return `status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

function priorityClass(priority) {
  return `priority-${priority}`;
}

function makeLabel(text, className) {
  const label = document.createElement("span");
  label.className = className;
  label.textContent = text;
  return label;
}

function slaStatus(complaint, now) {
  if (complaint.status === "Needs information") return "SLA paused";
  const dueAt = getSlaDueAt(complaint);
  if (!Number.isFinite(dueAt)) {
    return "On track";
  }
  if (dueAt <= now) {
    return "Overdue";
  }
  const createdAt = Date.parse(complaint.createdAt);
  const targetDuration = dueAt - createdAt;
  return targetDuration > 0 && (now - createdAt) / targetDuration >= 0.8
    ? "Due soon"
    : "On track";
}

function filteredQueue() {
  let rows = dashboardData.queue;
  const searchTerm = document.getElementById("global-search-input").value.trim().toLowerCase();
  return searchTerm
    ? rows.filter((complaint) => (
      complaint.reference.toLowerCase().includes(searchTerm)
        || complaint.title.toLowerCase().includes(searchTerm)
    ))
    : rows;
}

function renderQueue() {
  queueBody.replaceChildren();
  const rows = filteredQueue();
  queueEmpty.hidden = rows.length > 0;
  if (rows.length === 0) {
    return;
  }

  for (const row of rows) {
    const tr = document.createElement("tr");
    const values = [row.reference, row.title, row.category];
    values.forEach((value, index) => {
      const td = document.createElement("td");
      if (index === 0) {
        td.textContent = value;
      } else if (index === 1) {
        td.className = "complaint-title";
        td.textContent = value;
      } else {
        td.textContent = value;
      }
      tr.append(td);
    });

    const priorityCell = document.createElement("td");
    priorityCell.append(makeLabel(row.priority, `priority-label ${priorityClass(row.priority)}`));
    tr.append(priorityCell);

    const statusCell = document.createElement("td");
    statusCell.append(makeLabel(row.status, `status-label ${statusClass(row.status)}`));
    tr.append(statusCell);

    const slaCell = document.createElement("td");
    const sla = slaStatus(row, Date.now());
    const slaClass = sla === "Overdue" ? "sla-overdue"
      : sla === "Due soon" ? "sla-due-soon"
        : sla === "SLA paused" ? "sla-paused" : "sla-on-track";
    slaCell.append(makeLabel(sla, `sla-label ${slaClass}`));
    tr.append(slaCell);
    queueBody.append(tr);
  }
}

function greetingForHour(hour) {
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 17) {
    return "Good afternoon";
  }
  return "Good evening";
}

function loadDashboard() {
  if (!officer) {
    return;
  }

  try {
    const categories = getCategories();
    const assignedCategories = categories
      .filter((category) => officer.assignedCategoryIds.includes(category.id))
      .map((category) => category.name);
    const notifications = getNotifications();
    dashboardData = {
      complaints: getComplaints(),
      queue: getQueuePreview(),
      stats: getStats()
    };

    document.getElementById("dashboard-title").textContent =
      `${greetingForHour(new Date().getHours())}, ${officer.displayName}`;
    document.getElementById("profile-name").textContent = officer.displayName;
    document.getElementById("profile-categories").textContent =
      assignedCategories.length ? assignedCategories.join(", ") : "No assigned categories";

    for (const [key, element] of Object.entries(statElements)) {
      element.textContent = String(dashboardData.stats[key]);
    }
    document.getElementById("stat-delay-needs-reason").textContent =
      String(getOverdueWithoutDelayReasonCount());

    const notificationCount = document.getElementById("notification-count");
    const notificationButton = document.getElementById("notification-button");
    notificationCount.textContent = String(notifications.length);
    notificationCount.hidden = notifications.length === 0;
    notificationButton.setAttribute("aria-label", `Notifications, ${notifications.length} unread`);
    renderQueue();
  } catch {
    dashboardError.textContent = "Demo data could not be loaded. Reset demo data from the sign-in page and try again.";
    dashboardError.hidden = false;
    queueBody.replaceChildren();
  }
}

document.getElementById("global-search").addEventListener("submit", (event) => {
  event.preventDefault();
  const search = document.getElementById("global-search-input").value.trim();
  window.location.assign(`/officer/app.html#search?q=${encodeURIComponent(search)}`);
});

document.getElementById("global-search-input").addEventListener("input", renderQueue);

loadDashboard();
