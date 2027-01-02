import {
  assignOfficer,
  changePriority,
  changeStatus,
  getCategories,
  getComplaint,
  getComplaints,
  getAllowedTransitions,
  getOfficersForCategory,
  getNotifications,
  getRecurringIssues,
  escalateComplaint,
  getEscalations,
  resolveEscalation,
  getCurrentOfficer,
  markEmergencyReviewed,
  getSlaDueAt,
  getLatestStatusEvent,
  requireOfficer
} from "./store.js";
import { emergencyText, isPossibleEmergency } from "./emergency.js";
import { openDelayReasonDialog } from "./delay-reasons.js";

const officer = requireOfficer();
const queuePanel = document.querySelector(".queue-panel");
const rowsElement = document.getElementById("complaint-rows");
const emptyState = document.getElementById("empty-state");
const queueError = document.getElementById("queue-error");
const queueMessage = document.getElementById("queue-message");
const selectedIds = new Set();
const terminalStatuses = new Set(["Resolved", "Closed", "Rejected", "Duplicate"]);
const pageUrl = new URL(window.location.href);
const tabButtons = [...document.querySelectorAll("[data-tab]")];
const filterElements = [
  document.getElementById("queue-search"),
  document.getElementById("filter-status"),
  document.getElementById("filter-priority"),
  document.getElementById("filter-category"),
  document.getElementById("filter-age"),
  document.getElementById("filter-officer"),
  document.getElementById("filter-tag")
];
let complaints = [];
let categories = [];
let tab = pageUrl.searchParams.get("tab") || "all";
let sortKey = "createdAt";
let sortDirection = "descending";
let currentPage = 1;
let pageSize = 10;
let focusedRow = null;
let dialogState = null;
let resolvedThisWeekFilter = false;
let recurringIssues = [];
let recurringIds = new Set();

const drawer = document.getElementById("complaint-drawer");
const drawerBackdrop = document.getElementById("drawer-backdrop");
const actionDialog = document.getElementById("queue-action-dialog");
const actionForm = document.getElementById("queue-action-form");

function isOverdue(complaint, now = Date.now()) {
  return !terminalStatuses.has(complaint.status)
    && complaint.status !== "Needs information"
    && getSlaDueAt(complaint) !== null
    && getSlaDueAt(complaint) <= now;
}

function slaFor(complaint, now = Date.now()) {
  if (complaint.status === "Needs information") {
    return { label: "SLA paused", className: "paused", progress: 0 };
  }
  const dueAt = getSlaDueAt(complaint);
  if (!Number.isFinite(dueAt)) {
    return { label: "On track", className: "on-track", progress: 10 };
  }
  if (dueAt <= now) {
    return { label: "Overdue", className: "overdue", progress: 100 };
  }
  const createdAt = Date.parse(complaint.createdAt);
  const total = dueAt - createdAt;
  const elapsed = now - createdAt;
  const progress = total > 0 ? Math.max(0, Math.min(100, elapsed / total * 100)) : 10;
  return progress >= 80
    ? { label: "Due soon", className: "due-soon", progress }
    : { label: "On track", className: "on-track", progress };
}

function ageDays(complaint) {
  return Math.max(0, Math.floor((Date.now() - Date.parse(complaint.createdAt)) / 86400000));
}

function formatAge(complaint) {
  const days = ageDays(complaint);
  if (days === 0) {
    return "Under 24 hours";
  }
  return `${days} day${days === 1 ? "" : "s"}`;
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString();
}

function statusClass(status) {
  return `status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

function appendTextCell(row, value, className = "") {
  const cell = document.createElement("td");
  if (className) {
    cell.className = className;
  }
  cell.textContent = value || "Unassigned";
  row.append(cell);
  return cell;
}

function appendLabelCell(row, text, baseClass, modifier) {
  const cell = document.createElement("td");
  const label = document.createElement("span");
  label.className = `${baseClass} ${modifier}`;
  label.textContent = text;
  cell.append(label);
  row.append(cell);
  return cell;
}

function activeTabComplaints() {
  const now = Date.now();
  if (tab === "assigned") {
    return complaints.filter((complaint) => (
      complaint.assignedOfficerId === officer.id && !terminalStatuses.has(complaint.status)
    ));
  }
  if (tab === "overdue") {
    return complaints.filter((complaint) => isOverdue(complaint, now));
  }
  if (tab === "needs-information") {
    return complaints.filter((complaint) => complaint.status === "Needs information");
  }
  if (tab === "escalated") {
    return complaints.filter((complaint) => complaint.escalated);
  }
  if (tab === "emergency") {
    return complaints.filter((complaint) => isPossibleEmergency(complaint));
  }
  return complaints;
}

function filteredComplaints() {
  let result = activeTabComplaints();
  const search = document.getElementById("queue-search").value.trim().toLowerCase();
  const status = document.getElementById("filter-status").value;
  const priority = document.getElementById("filter-priority").value;
  const categoryId = document.getElementById("filter-category").value;
  const ageFilter = document.getElementById("filter-age").value;
  const officerId = document.getElementById("filter-officer").value;
  const tag = document.getElementById("filter-tag").value;
  const now = Date.now();

  if (search) {
    result = result.filter((complaint) => (
      complaint.reference.toLowerCase().includes(search)
        || complaint.title.toLowerCase().includes(search)
    ));
  }
  if (status) {
    result = result.filter((complaint) => complaint.status === status);
  }
  if (priority) {
    result = result.filter((complaint) => complaint.priority === priority);
  }
  if (categoryId) {
    result = result.filter((complaint) => complaint.categoryId === categoryId);
  }
  if (officerId) {
    result = result.filter((complaint) => complaint.assignedOfficerId === officerId);
  }
  if (tag === "Recurring location") {
    result = result.filter((complaint) => recurringIds.has(complaint.id));
  } else if (tag) {
    result = result.filter((complaint) => complaint.tags?.includes(tag));
  }
  if (ageFilter) {
    result = result.filter((complaint) => {
      const days = ageDays(complaint);
      if (ageFilter === "day") {
        return (now - Date.parse(complaint.createdAt)) < 86400000;
      }
      if (ageFilter === "week") {
        return days >= 1 && days <= 7;
      }
      if (ageFilter === "month") {
        return days >= 8 && days <= 30;
      }
      return days > 30;
    });
  }
  if (resolvedThisWeekFilter) {
    const monday = new Date();
    monday.setUTCHours(0, 0, 0, 0);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const weekStart = monday.toISOString();
    result = result.filter((complaint) => complaint.status_events.some((event) => (
      event.new_status === "Resolved" && event.timestamp >= weekStart
    )));
  }
  return result.sort((left, right) => compareComplaints(left, right, sortKey) * (
    sortDirection === "ascending" ? 1 : -1
  ));
}

function compareComplaints(left, right, key) {
  if (key === "createdAt") {
    return Date.parse(left.createdAt) - Date.parse(right.createdAt);
  }
  if (key === "priority") {
    const rank = { low: 1, normal: 2, high: 3 };
    return rank[left.priority] - rank[right.priority];
  }
  const leftValue = String(left[key] || "").toLowerCase();
  const rightValue = String(right[key] || "").toLowerCase();
  return leftValue.localeCompare(rightValue);
}

function updateTabCounts() {
  document.getElementById("count-all").textContent = String(complaints.length);
  document.getElementById("count-assigned").textContent = String(complaints.filter((complaint) => (
    complaint.assignedOfficerId === officer.id && !terminalStatuses.has(complaint.status)
  )).length);
  document.getElementById("count-overdue").textContent = String(
    complaints.filter((complaint) => isOverdue(complaint)).length
  );
  document.getElementById("count-information").textContent = String(complaints.filter((complaint) => (
    complaint.status === "Needs information"
  )).length);
  document.getElementById("count-escalated").textContent = String(
    complaints.filter((complaint) => complaint.escalated).length
  );
  document.getElementById("count-emergency").textContent = String(
    complaints.filter((complaint) => isPossibleEmergency(complaint)).length
  );
}

function setTab(nextTab, focus = false) {
  tab = nextTab;
  currentPage = 1;
  for (const button of tabButtons) {
    const selected = button.dataset.tab === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) {
      button.focus();
    }
  }
  render();
}

function updateSelectionDisplay() {
  const visiblePage = getVisiblePageRows();
  const selectedVisible = visiblePage.filter((complaint) => selectedIds.has(complaint.id));
  document.getElementById("bulk-toolbar").hidden = selectedIds.size === 0;
  document.getElementById("selected-count").textContent = `${selectedIds.size} selected`;
  const selectVisible = document.getElementById("select-visible");
  selectVisible.checked = visiblePage.length > 0 && selectedVisible.length === visiblePage.length;
  selectVisible.indeterminate = selectedVisible.length > 0 && selectedVisible.length < visiblePage.length;
  rowsElement.querySelectorAll("tr[data-id]").forEach((row) => {
    const checked = selectedIds.has(row.dataset.id);
    row.classList.toggle("selected-row", checked);
    const checkbox = row.querySelector('input[type="checkbox"]');
    if (checkbox) {
      checkbox.checked = checked;
    }
  });
}

function getVisiblePageRows() {
  const filtered = filteredComplaints();
  const start = (currentPage - 1) * pageSize;
  return filtered.slice(start, start + pageSize);
}

function renderRow(complaint) {
  const row = document.createElement("tr");
  row.tabIndex = 0;
  row.dataset.id = complaint.id;
  row.setAttribute("aria-label", `${complaint.reference}, ${complaint.title}. Open complaint summary.`);

  const checkboxCell = document.createElement("td");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = selectedIds.has(complaint.id);
  checkbox.setAttribute("aria-label", `Select ${complaint.reference}`);
  checkbox.dataset.selectId = complaint.id;
  checkboxCell.append(checkbox);
  row.append(checkboxCell);

  appendTextCell(row, complaint.reference);
  const titleCell = appendTextCell(row, complaint.title, "complaint-title");
  const recurringIssue = recurringIssues.find((issue) => (
    issue.complaints.some((item) => item.id === complaint.id)
  ));
  if (recurringIssue) {
    const badge = document.createElement("span");
    badge.className = "status-label";
    badge.textContent = `Recurring location · ${recurringIssue.count} in 30 days`;
    titleCell.append(document.createElement("br"), badge);
  }
  appendTextCell(row, complaint.category);
  appendLabelCell(row, complaint.priority, "priority-label", `priority-${complaint.priority}`);
  appendLabelCell(row, complaint.status, "status-label", statusClass(complaint.status));

  const assignedCell = appendTextCell(row, complaint.assignedOfficer || "Unassigned");
  assignedCell.hidden = !document.getElementById("toggle-assigned-column").checked;

  const targetCell = document.createElement("td");
  targetCell.className = "target-cell";
  const sla = slaFor(complaint);
  const progress = document.createElement("span");
  progress.className = `target-progress ${sla.className}`;
  progress.setAttribute("role", "img");
  progress.setAttribute("aria-label", `${sla.label} target progress`);
  const fill = document.createElement("span");
  fill.style.width = `${sla.progress}%`;
  progress.append(fill);
  targetCell.append(progress);
  const ageLabel = document.createElement("span");
  ageLabel.textContent = `${formatAge(complaint)} · `;
  targetCell.append(ageLabel);
  const targetLabel = document.createElement("span");
  targetLabel.className = `target-label ${sla.className}`;
  targetLabel.textContent = sla.label;
  targetCell.append(targetLabel);
  row.append(targetCell);

  const actionsCell = document.createElement("td");
  const actions = document.createElement("div");
  actions.className = "row-actions";
  const transitions = new Set(getAllowedTransitions(complaint.id));
  const actionSpecs = [
    { action: "verify", text: "Verify", enabled: complaint.status === "Submitted", reason: "Only submitted complaints can be verified." },
    { action: "assign", text: "Assign", enabled: ["Submitted", "Under review", "Assigned"].includes(complaint.status), reason: `A ${complaint.status} complaint cannot be assigned.` },
    { action: "request", text: "Request info", enabled: transitions.has("Needs information"), reason: `Information cannot be requested from ${complaint.status}.` }
  ];
  actionSpecs.forEach((spec) => {
    const button = document.createElement("button");
    button.className = "small-button";
    button.type = "button";
    button.textContent = spec.text;
    button.dataset.queueAction = spec.action;
    button.disabled = !spec.enabled;
    button.title = spec.enabled ? spec.text : spec.reason;
    button.setAttribute("aria-label", `${spec.text} ${complaint.reference}${spec.enabled ? "" : `: ${spec.reason}`}`);
    actions.append(button);
  });
  if (isOverdue(complaint)) {
    const delay = document.createElement("button");
    delay.className = "small-button";
    delay.type = "button";
    delay.textContent = "Delay reason";
    delay.dataset.queueAction = "delay";
    delay.dataset.delayFor = complaint.id;
    delay.setAttribute("aria-label", `Record delay reason for ${complaint.reference}`);
    actions.append(delay);
  }
  actionsCell.append(actions);
  row.append(actionsCell);
  return row;
}

function render() {
  const filtered = filteredComplaints();
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  rowsElement.replaceChildren(...pageRows.map(renderRow));
  emptyState.hidden = filtered.length > 0;
  document.getElementById("result-count").textContent = filtered.length
    ? `Showing ${start + 1}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length}`
    : "0 complaints";
  document.getElementById("page-indicator").textContent = `Page ${currentPage} of ${pageCount}`;
  document.getElementById("previous-page").disabled = currentPage <= 1;
  document.getElementById("next-page").disabled = currentPage >= pageCount;
  const count = filterElements.filter((element) => element.value !== "").length
    + (tab === "all" ? 0 : 1)
    + (resolvedThisWeekFilter ? 1 : 0);
  document.getElementById("active-filter-count").textContent = `${count} active filter${count === 1 ? "" : "s"}`;
  const selectVisible = document.getElementById("select-visible");
  selectVisible.disabled = pageRows.length === 0;
  selectVisible.checked = pageRows.length > 0 && pageRows.every((complaint) => selectedIds.has(complaint.id));
  selectVisible.indeterminate = pageRows.some((complaint) => selectedIds.has(complaint.id))
    && !selectVisible.checked;
  document.querySelectorAll("[data-sort]").forEach((button) => {
    const heading = button.closest("th");
    if (heading) {
      heading.setAttribute("aria-sort", button.dataset.sort === sortKey ? sortDirection : "none");
    }
  });
  updateSelectionDisplay();
}

function setOptions(select, options, initialLabel) {
  const currentValue = select.value;
  select.replaceChildren(new Option(initialLabel, ""));
  options.forEach((option) => select.add(new Option(option.label, option.value)));
  if (options.some((option) => option.value === currentValue)) {
    select.value = currentValue;
  }
}

function fillFilterOptions() {
  setOptions(
    document.getElementById("filter-category"),
    categories.map((category) => ({ label: category.name, value: category.id })),
    "All categories"
  );
  const officersById = new Map();
  categories.forEach((category) => {
    getOfficersForCategory(category.id).forEach((assignedOfficer) => {
      officersById.set(assignedOfficer.id, assignedOfficer.displayName);
    });
  });
  setOptions(
    document.getElementById("filter-officer"),
    [...officersById].map(([value, label]) => ({ value, label })),
    "Any officer"
  );
}

function updateHeader() {
  const assignedCategories = categories
    .filter((category) => officer.assignedCategoryIds.includes(category.id))
    .map((category) => category.name);
  document.getElementById("profile-name").textContent = officer.displayName;
  document.getElementById("profile-categories").textContent = assignedCategories.join(", ");
  const unread = getNotifications().length;
  const notificationButton = document.getElementById("notification-button");
  document.getElementById("notification-count").textContent = String(unread);
  document.getElementById("notification-count").hidden = unread === 0;
  notificationButton.setAttribute("aria-label", `Notifications, ${unread} unread`);
}

function appendHistoryItem(list, title, timestamp, message, actor) {
  const item = document.createElement("li");
  const heading = document.createElement("strong");
  heading.textContent = title;
  item.append(heading);
  if (message) {
    const text = document.createElement("p");
    text.textContent = message;
    item.append(text);
  }
  const time = document.createElement("time");
  time.dateTime = timestamp;
  time.textContent = formatTime(timestamp);
  item.append(time);
  if (actor) {
    const actorText = document.createElement("span");
    actorText.className = "history-actor";
    actorText.textContent = actor;
    item.append(actorText);
  }
  list.append(item);
}

function openDrawer(id, row) {
  const complaint = getComplaint(id);
  if (!complaint) {
    queueError.textContent = "Complaint not found in your assigned categories.";
    queueError.hidden = false;
    return;
  }
  focusedRow = row;
  document.getElementById("drawer-reference").textContent = complaint.reference;
  document.getElementById("drawer-title").textContent = complaint.title;
  document.getElementById("drawer-description").textContent = complaint.description;
  const badges = document.getElementById("drawer-feature-badges");
  badges.replaceChildren();
  if (complaint.escalated) {
    const badge = document.createElement("span");
    badge.className = "escalated-badge";
    badge.textContent = "Escalated";
    badges.append(badge);
  }
  const recurringIssue = recurringIssues.find((issue) => (
    issue.complaints.some((item) => item.id === complaint.id)
  ));
  if (recurringIssue) {
    const badge = document.createElement("span");
    badge.className = "status-label";
    badge.textContent = `Recurring location · ${recurringIssue.count} in 30 days`;
    badges.append(badge);
  }
  if (isPossibleEmergency(complaint)) {
    const badge = document.createElement("span");
    badge.className = "emergency-badge";
    badge.textContent = "Possible emergency";
    badges.append(badge);
  }
  document.getElementById("drawer-emergency-banner").hidden = !isPossibleEmergency(complaint);
  const drawerEmergency = document.getElementById("drawer-emergency-banner");
  const drawerEmergencyText = drawerEmergency.querySelector("p");
  if (drawerEmergencyText) drawerEmergencyText.textContent = emergencyText();
  const existingReview = drawerEmergency.querySelector("button");
  existingReview?.remove();
  if (isPossibleEmergency(complaint) && !complaint.emergencyReviewed) {
    const review = document.createElement("button");
    review.type = "button";
    review.className = "secondary-button";
    review.textContent = "I have reviewed this";
    review.addEventListener("click", () => showDialog("emergency-review", [complaint.id]));
    drawerEmergency.append(review);
  }
  const facts = document.getElementById("drawer-facts");
  facts.replaceChildren();
  [
    ["Category", complaint.category],
    ["Priority", complaint.priority],
    ["Status", complaint.status],
    ["Assigned officer", complaint.assignedOfficer || "Unassigned"],
    ["Location", complaint.location || "Not recorded"],
    ["Age", formatAge(complaint)]
  ].forEach(([term, value]) => {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    wrapper.append(dt, dd);
    facts.append(wrapper);
  });

  const publicHistory = document.getElementById("drawer-public-history");
  publicHistory.replaceChildren();
  const historyItems = [
    ...complaint.status_events.map((event) => ({
      title: `${event.old_status || "Report created"} → ${event.new_status}`,
      timestamp: event.timestamp,
      message: event.public_message,
      actor: event.actor_id
    })),
    ...(complaint.public_updates || []).map((update) => ({
      title: "Public update",
      timestamp: update.timestamp,
      message: update.message,
      actor: update.actor_id
    }))
  ].sort((left, right) => left.timestamp.localeCompare(right.timestamp));
  historyItems.forEach((item) => appendHistoryItem(publicHistory, item.title, item.timestamp, item.message, item.actor));
  if (historyItems.length === 0) {
    appendHistoryItem(publicHistory, "No public history recorded", complaint.createdAt, "", "");
  }

  const notes = document.getElementById("drawer-internal-notes");
  notes.replaceChildren();
  complaint.internalNotes.forEach((note) => appendHistoryItem(notes, "Internal note", note.timestamp, note.note, note.actor_id));
  if (complaint.internalNotes.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No internal notes recorded.";
    notes.append(item);
  }

  document.getElementById("drawer-detail-link").href =
    `/officer/complaint-detail.html?id=${encodeURIComponent(complaint.id)}`;
  const escalateButton = document.getElementById("drawer-escalate");
  escalateButton.onclick = () => showDialog("escalate", [complaint.id], escalateButton);
  drawer.hidden = false;
  drawerBackdrop.hidden = false;
  document.getElementById("drawer-close").focus();
}

function closeDrawer() {
  if (drawer.hidden) {
    return;
  }
  drawer.hidden = true;
  drawerBackdrop.hidden = true;
  if (focusedRow?.isConnected) {
    focusedRow.focus();
  }
}

function showQueueMessage(message, isError = false) {
  queueMessage.textContent = message;
  queueMessage.classList.toggle("error-state", isError);
  queueError.hidden = true;
}

function showDialog(type, ids, button) {
  dialogState = { type, ids, button: button || document.activeElement };
  const title = document.getElementById("queue-action-title");
  const description = document.getElementById("queue-action-description");
  const officerField = document.getElementById("dialog-officer-field");
  const priorityField = document.getElementById("dialog-priority-field");
  const reasonField = document.getElementById("dialog-reason-field");
  const messageField = document.getElementById("dialog-message-field");
  const submit = document.getElementById("dialog-submit");
  const error = document.getElementById("dialog-error");
  error.hidden = true;
  document.getElementById("dialog-reason").value = "";
  document.getElementById("dialog-message").value = "";

  officerField.hidden = type !== "assign";
  priorityField.hidden = type !== "priority";
  reasonField.hidden = type !== "priority" && type !== "escalate"
    && type !== "resolve-escalation" && type !== "emergency-review";
  messageField.hidden = type !== "request";

  if (type === "assign") {
    title.textContent = ids.length > 1 ? "Bulk assign complaints" : "Assign complaint";
    description.textContent = "Choose an officer assigned to every selected complaint category.";
    const scoped = ids.map((id) => getComplaint(id));
    let eligible = null;
    scoped.forEach((complaint) => {
      const options = new Set(getOfficersForCategory(complaint.categoryId).map((candidate) => candidate.id));
      eligible = eligible === null ? options : new Set([...eligible].filter((candidateId) => options.has(candidateId)));
    });
    const officerSelect = document.getElementById("dialog-officer");
    officerSelect.replaceChildren();
    const options = getOfficersForCategory(scoped[0].categoryId)
      .filter((candidate) => eligible?.has(candidate.id));
    options.forEach((candidate) => officerSelect.add(new Option(candidate.displayName, candidate.id)));
    submit.textContent = "Assign";
  } else if (type === "priority") {
    title.textContent = ids.length > 1 ? "Bulk change priority" : "Change priority";
    description.textContent = "Choose a priority and record the reason for this override.";
    submit.textContent = "Save priority";
  } else if (type === "escalate") {
    title.textContent = "Escalate complaint";
    description.textContent = "Record a reason for review by an officer assigned to this category.";
    reasonField.hidden = false;
    submit.textContent = "Escalate";
  } else if (type === "resolve-escalation") {
    title.textContent = "Resolve escalation";
    description.textContent = "Record the required escalation resolution note.";
    reasonField.hidden = false;
    submit.textContent = "Resolve escalation";
  } else if (type === "emergency-review") {
    title.textContent = "Emergency review";
    description.textContent = "Record a short note confirming this possible emergency was reviewed.";
    reasonField.hidden = false;
    submit.textContent = "Record review";
  } else {
    title.textContent = "Request information";
    description.textContent = "Add the public question or information needed from the reporter.";
    submit.textContent = "Send request";
  }
  queuePanel.setAttribute("tabindex", "-1");
  actionDialog.showModal();
  const firstField = type === "assign" ? document.getElementById("dialog-officer")
    : type === "priority" ? document.getElementById("dialog-priority")
      : type === "escalate" || type === "resolve-escalation" || type === "emergency-review"
        ? document.getElementById("dialog-reason")
      : document.getElementById("dialog-message");
  firstField.focus();
}

actionDialog.addEventListener("close", () => {
  dialogState = null;
});

function closeActionDialog() {
  const returnFocus = dialogState?.button;
  if (actionDialog.open) {
    actionDialog.close();
  }
  dialogState = null;
  if (returnFocus?.isConnected && !returnFocus.disabled) returnFocus.focus();
  else queuePanel.focus();
}

function rowAction(button, row) {
  const id = row.dataset.id;
  const complaint = getComplaint(id);
  if (!complaint) {
    throw new Error("Complaint not found in your assigned categories.");
  }
  if (button.dataset.queueAction === "verify") {
    const overdueBeforeChange = isOverdue(complaint);
    changeStatus(id, "Under review");
    announceUndo(id);
    showQueueMessage(`${complaint.reference} verified and moved to Under review.`);
    refresh();
    if (overdueBeforeChange) openDelayReasonDialog(id, refresh);
  } else if (button.dataset.queueAction === "delay") {
    openDelayReasonDialog(id, () => {
      refresh();
      showQueueMessage("Delay reason recorded.");
    });
  } else if (button.dataset.queueAction === "assign") {
    showDialog("assign", [id], button);
  } else {
    showDialog("request", [id], button);
  }
}

function announceUndo(id) {
  const statusEvent = getLatestStatusEvent(id);
  if (statusEvent) {
    window.dispatchEvent(new CustomEvent("status-change-recorded", {
      detail: { complaintId: id, eventId: statusEvent.id }
    }));
  }
}

function submitDialog(event) {
  event.preventDefault();
  const error = document.getElementById("dialog-error");
  error.hidden = true;
  if (!dialogState) {
    return;
  }
  const overdueIds = dialogState.ids.filter((id) => {
    const item = getComplaint(id);
    return item && isOverdue(item);
  });
  const changedIds = [];
  try {
    if (dialogState.type === "assign") {
      const selectedOfficer = document.getElementById("dialog-officer").value;
      const selectedComplaints = dialogState.ids.map((id) => getComplaint(id));
      selectedComplaints.forEach((complaint) => {
        if (!["Submitted", "Under review", "Assigned"].includes(complaint.status)) {
          throw new Error(`${complaint.reference} cannot be assigned from ${complaint.status}.`);
        }
        if (!getOfficersForCategory(complaint.categoryId).some((candidate) => (
          candidate.id === selectedOfficer
        ))) {
          throw new Error("The selected officer is not assigned to every selected category.");
        }
      });
      for (const id of dialogState.ids) {
        let complaint = getComplaint(id);
        if (complaint.status === "Submitted") {
          changeStatus(id, "Under review");
          changedIds.push(id);
          complaint = getComplaint(id);
        }
        assignOfficer(id, selectedOfficer);
      }
      showQueueMessage(`${dialogState.ids.length} complaint${dialogState.ids.length === 1 ? "" : "s"} assigned.`);
    } else if (dialogState.type === "priority") {
      const priority = document.getElementById("dialog-priority").value;
      const reason = document.getElementById("dialog-reason").value;
      if (!reason.trim()) {
        throw new Error("A reason is required to change priority.");
      }
      dialogState.ids.forEach((id) => {
        const complaint = getComplaint(id);
        if (["Resolved", "Closed", "Rejected", "Duplicate"].includes(complaint.status)) {
          throw new Error(`Priority cannot be changed for ${complaint.reference}.`);
        }
      });
      dialogState.ids.forEach((id) => changePriority(id, priority, reason));
      changedIds.push(...dialogState.ids);
      showQueueMessage(`Priority updated for ${dialogState.ids.length} complaint${dialogState.ids.length === 1 ? "" : "s"}.`);
    } else if (dialogState.type === "escalate") {
      const reason = document.getElementById("dialog-reason").value.trim();
      if (reason.length < 10) {
        throw new Error("Escalation reason must be at least 10 characters.");
      }
      escalateComplaint(dialogState.ids[0], reason);
      showQueueMessage("Complaint escalated for category review.");
    } else if (dialogState.type === "resolve-escalation") {
      const note = document.getElementById("dialog-reason").value.trim();
      if (!note) {
        throw new Error("A resolution note is required.");
      }
      resolveEscalation(dialogState.ids[0], note);
      showQueueMessage("Escalation resolved.");
    } else if (dialogState.type === "emergency-review") {
      const note = document.getElementById("dialog-reason").value.trim();
      if (!note) {
        throw new Error("A review note is required.");
      }
      markEmergencyReviewed(dialogState.ids[0], note);
      showQueueMessage("Emergency review recorded.");
    } else {
      const message = document.getElementById("dialog-message").value.trim();
      if (!message) {
        throw new Error("Enter the information needed from the reporter.");
      }
      const id = dialogState.ids[0];
      changeStatus(id, "Needs information", { publicMessage: message });
      changedIds.push(id);
      showQueueMessage("Information request recorded in public history.");
    }
    closeActionDialog();
    changedIds.forEach(announceUndo);
    selectedIds.clear();
    refresh();
    queuePanel.focus();
    if (overdueIds.length) openDelayReasonDialog(overdueIds[0], refresh);
  } catch (actionError) {
    error.textContent = actionError.message;
    error.hidden = false;
  }
}

function exportCsv() {
  const columns = [
    ["Reference", "reference"],
    ["Complaint", "title"],
    ["Category", "category"],
    ["Priority", "priority"],
    ["Status", "status"],
    ["Assigned officer", "assignedOfficer"],
    ["Age in days", null],
    ["Target status", null]
  ];
  const rows = filteredComplaints().map((complaint) => {
    const sla = slaFor(complaint);
    return [
      complaint.reference,
      complaint.title,
      complaint.category,
      complaint.priority,
      complaint.status,
      complaint.assignedOfficer || "",
      String(ageDays(complaint)),
      sla.label
    ];
  });
  const csv = [columns.map(([label]) => label), ...rows]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = "spot-and-solve-complaint-queue.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function populateFiltersFromUrl() {
  const initialStatus = pageUrl.searchParams.get("status");
  if (initialStatus) {
    document.getElementById("filter-status").value = initialStatus;
  }
  const initialSearch = pageUrl.searchParams.get("search");
  if (initialSearch) {
    document.getElementById("queue-search").value = initialSearch;
  }
  resolvedThisWeekFilter = pageUrl.searchParams.get("resolved") === "week";
  if (["all", "assigned", "overdue", "needs-information", "escalated", "emergency"].includes(tab)) {
    setTab(tab);
  } else {
    tab = "all";
  }
}

function renderEscalations() {
  let panel = document.getElementById("category-escalations");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "category-escalations";
    panel.className = "dashboard-panel";
    panel.setAttribute("aria-labelledby", "category-escalations-title");
    panel.innerHTML = '<div class="panel-heading"><div><h2 id="category-escalations-title">Escalations</h2><p>Open escalations for complaints in your assigned categories.</p></div></div><div id="category-escalation-list"></div>';
    document.querySelector(".page-content")?.append(panel);
  }
  const list = panel.querySelector("#category-escalation-list");
  list.replaceChildren();
  const escalations = getEscalations();
  if (!escalations.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No open escalations.";
    list.append(empty);
    return;
  }
  escalations.forEach((escalation) => {
    const item = document.createElement("article");
    item.className = "escalation-item";
    const title = document.createElement("strong");
    title.textContent = `${escalation.reference} — ${escalation.title}`;
    const reason = document.createElement("p");
    reason.textContent = escalation.reason;
    const resolve = document.createElement("button");
    resolve.type = "button";
    resolve.className = "secondary-button";
    resolve.textContent = "Resolve escalation";
    resolve.addEventListener("click", () => showDialog("resolve-escalation", [escalation.id], resolve));
    item.append(title, reason, resolve);
    list.append(item);
  });
}

function refresh() {
  try {
    complaints = getComplaints();
    recurringIssues = getRecurringIssues();
    recurringIds = new Set(recurringIssues.flatMap((issue) => issue.complaints.map((item) => item.id)));
    updateTabCounts();
    render();
    renderEscalations();
    queueError.hidden = true;
  } catch (error) {
    queueError.textContent = error.message || "Complaint queue could not be loaded.";
    queueError.hidden = false;
  }
}

function initialize() {
  if (!officer) {
    return;
  }
  try {
    complaints = getComplaints();
    categories = getCategories().filter((category) => officer.assignedCategoryIds.includes(category.id));
    updateHeader();
    fillFilterOptions();
    populateFiltersFromUrl();
    updateTabCounts();
    refresh();
  } catch (error) {
    queueError.textContent = error.message || "Complaint queue could not be loaded.";
    queueError.hidden = false;
  }
}

tabButtons.forEach((button, index) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
  button.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const nextIndex = event.key === "Home" ? 0
      : event.key === "End" ? tabButtons.length - 1
        : (index + (event.key === "ArrowRight" ? 1 : -1) + tabButtons.length) % tabButtons.length;
    setTab(tabButtons[nextIndex].dataset.tab, true);
  });
});

filterElements.forEach((element) => {
  element.addEventListener("input", () => {
    currentPage = 1;
    render();
  });
  element.addEventListener("change", () => {
    currentPage = 1;
    render();
  });
});

document.getElementById("clear-filters").addEventListener("click", () => {
  filterElements.forEach((element) => {
    element.value = "";
  });
  resolvedThisWeekFilter = false;
  setTab("all");
  pageUrl.search = "";
  window.history.replaceState({}, "", pageUrl);
  currentPage = 1;
  queueMessage.textContent = "";
});

document.getElementById("page-size").addEventListener("change", (event) => {
  pageSize = Number(event.target.value);
  currentPage = 1;
  render();
});
document.getElementById("previous-page").addEventListener("click", () => {
  currentPage -= 1;
  render();
});
document.getElementById("next-page").addEventListener("click", () => {
  currentPage += 1;
  render();
});

document.querySelectorAll("[data-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    if (sortKey === button.dataset.sort) {
      sortDirection = sortDirection === "ascending" ? "descending" : "ascending";
    } else {
      sortKey = button.dataset.sort;
      sortDirection = "ascending";
    }
    render();
  });
});

document.getElementById("toggle-assigned-column").addEventListener("change", (event) => {
  const visible = event.target.checked;
  document.getElementById("assigned-heading").hidden = !visible;
  render();
});

document.querySelectorAll("[data-density]").forEach((button) => {
  button.addEventListener("click", () => {
    const compact = button.dataset.density === "compact";
    queuePanel.classList.toggle("density-compact", compact);
    document.querySelectorAll("[data-density]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
    });
  });
});

rowsElement.addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-id]");
  if (!row) {
    return;
  }
  if (event.target.matches("[data-select-id]")) {
    const id = event.target.dataset.selectId;
    if (event.target.checked) {
      selectedIds.add(id);
    } else {
      selectedIds.delete(id);
    }
    updateSelectionDisplay();
    return;
  }
  const action = event.target.closest("[data-queue-action]");
  if (action) {
    event.stopPropagation();
    try {
      rowAction(action, row);
    } catch (error) {
      queueError.textContent = error.message;
      queueError.hidden = false;
    }
    return;
  }
  if (!event.target.closest("button, input, a, select, label")) {
    openDrawer(row.dataset.id, row);
  }
});

rowsElement.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key) || event.target.tagName !== "TR") {
    return;
  }
  const row = event.target.closest("tr[data-id]");
  if (row) {
    event.preventDefault();
    openDrawer(row.dataset.id, row);
  }
});

document.getElementById("select-visible").addEventListener("change", (event) => {
  getVisiblePageRows().forEach((complaint) => {
    if (event.target.checked) {
      selectedIds.add(complaint.id);
    } else {
      selectedIds.delete(complaint.id);
    }
  });
  updateSelectionDisplay();
});

document.getElementById("bulk-assign").addEventListener("click", (event) => {
  showDialog("assign", [...selectedIds], event.currentTarget);
});
document.getElementById("bulk-priority").addEventListener("click", (event) => {
  showDialog("priority", [...selectedIds], event.currentTarget);
});
actionForm.addEventListener("submit", submitDialog);
document.getElementById("dialog-cancel").addEventListener("click", closeActionDialog);
document.getElementById("export-csv").addEventListener("click", exportCsv);

document.getElementById("drawer-close").addEventListener("click", closeDrawer);
drawerBackdrop.addEventListener("click", closeDrawer);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDrawer();
    return;
  }
  if (event.key === "Tab" && !drawer.hidden) {
    const focusable = [...drawer.querySelectorAll("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])")];
    if (focusable.length === 0) {
      event.preventDefault();
      drawer.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
document.getElementById("global-search-input").addEventListener("input", (event) => {
  document.getElementById("queue-search").value = event.target.value;
  currentPage = 1;
  render();
});
document.getElementById("global-search").addEventListener("submit", (event) => {
  event.preventDefault();
  const query = document.getElementById("global-search-input").value.trim();
  window.location.assign(`/officer/app.html#search?q=${encodeURIComponent(query)}`);
});

initialize();
window.addEventListener("complaint-data-refresh", refresh);
