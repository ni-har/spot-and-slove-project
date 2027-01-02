import {
  addInternalNote,
  addPublicUpdate,
  assignOfficer,
  changePriority,
  changeStatus,
  getAllowedTransitions,
  getCategories,
  getComplaint,
  getDuplicateCandidates,
  getDuplicateSurvivors,
  getNotifications,
  getOfficersForCategory,
  getSlaDueAt,
  getLatestStatusEvent,
  escalateComplaint,
  isComplaintOverdue,
  markEmergencyReviewed,
  requireOfficer
} from "./store.js";
import { emergencyText, isPossibleEmergency } from "./emergency.js";
import { mountComplaintWorkOrders } from "./work-orders.js";
import { createRecurringBadge, mountRecurringComplaintDetails } from "./recurring-issues.js";
import { mountComplaintDelayReasons, openDelayReasonDialog } from "./delay-reasons.js";

const officer = requireOfficer();
const complaintId = new URLSearchParams(window.location.search).get("id");
const content = document.getElementById("detail-content");
const errorElement = document.getElementById("detail-error");
const feedback = document.getElementById("detail-feedback");
const dialog = document.getElementById("detail-action-dialog");
const form = document.getElementById("detail-action-form");
const terminalStatuses = new Set(["Resolved", "Closed", "Rejected", "Duplicate"]);
let activeAction = null;
let complaint = null;
let duplicateCandidates = [];
let duplicateSurvivors = [];

function formatTime(timestamp) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString();
}

function ageDays(item) {
  return Math.max(0, Math.floor((Date.now() - Date.parse(item.createdAt)) / 86400000));
}

function formatAge(item) {
  const days = ageDays(item);
  return `${days} day${days === 1 ? "" : "s"}`;
}

function getSla(item) {
  if (item.status === "Needs information") {
    return { label: "SLA paused", className: "paused", progress: 0 };
  }
  const now = Date.now();
  const created = Date.parse(item.createdAt);
  const due = getSlaDueAt(item);
  if (!Number.isFinite(due)) {
    return { label: "On track", className: "on-track", progress: 10 };
  }
  if (due <= now) {
    return { label: "Overdue", className: "overdue", progress: 100 };
  }
  const progress = due > created ? Math.max(0, Math.min(100, (now - created) / (due - created) * 100)) : 10;
  return progress >= 80
    ? { label: "Due soon", className: "due-soon", progress }
    : { label: "On track", className: "on-track", progress };
}

function updateHeader() {
  const categories = officer.assignedCategoryIds;
  document.getElementById("profile-name").textContent = officer.displayName;
  document.getElementById("profile-categories").textContent = categories.join(", ");
  const unread = getNotifications().length;
  const notificationCount = document.getElementById("notification-count");
  notificationCount.textContent = String(unread);
  notificationCount.hidden = unread === 0;
  document.getElementById("notification-button").setAttribute(
    "aria-label",
    `Notifications, ${unread} unread`
  );
}

function appendHistoryItem(list, title, timestamp, message, actor) {
  const item = document.createElement("li");
  const heading = document.createElement("strong");
  heading.textContent = title;
  item.append(heading);
  if (message) {
    const body = document.createElement("p");
    body.textContent = message;
    item.append(body);
  }
  const time = document.createElement("time");
  time.dateTime = timestamp;
  time.textContent = formatTime(timestamp);
  item.append(time);
  if (actor) {
    const actorLabel = document.createElement("span");
    actorLabel.className = "history-actor";
    actorLabel.textContent = actor;
    item.append(actorLabel);
  }
  list.append(item);
}

function renderHistory() {
  const publicHistory = document.getElementById("public-history");
  publicHistory.replaceChildren();
  const timeline = [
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
  timeline.forEach((item) => appendHistoryItem(
    publicHistory,
    item.title,
    item.timestamp,
    item.message,
    item.actor
  ));
  if (timeline.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No public history recorded.";
    publicHistory.append(item);
  }

  const internalNotes = document.getElementById("internal-notes");
  internalNotes.replaceChildren();
  complaint.internalNotes.forEach((note) => appendHistoryItem(
    internalNotes,
    "Internal note",
    note.timestamp,
    note.note,
    note.actor_id
  ));
  if (complaint.internalNotes.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No internal notes recorded.";
    internalNotes.append(item);
  }

  const escalationHistory = document.getElementById("escalation-history");
  escalationHistory.replaceChildren();
  (complaint.escalationEvents || []).forEach((event) => appendHistoryItem(
    escalationHistory,
    event.event === "resolved" ? "Escalation resolved" : "Escalated for review",
    event.timestamp,
    event.reason || event.note,
    event.actor_id
  ));
  if (!escalationHistory.children.length) {
    const item = document.createElement("li");
    item.textContent = "No escalation history recorded.";
    escalationHistory.append(item);
  }
}

function renderCandidates() {
  const list = document.getElementById("duplicate-candidates");
  list.replaceChildren();
  if (duplicateCandidates.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No similar complaints found in this category.";
    list.append(item);
    return;
  }
  duplicateCandidates.forEach((candidate) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = "candidate-link";
    link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(candidate.id)}`;
    link.textContent = `${candidate.reference} — ${candidate.title}`;
    const meta = document.createElement("span");
    meta.className = "candidate-meta";
    meta.textContent = `${candidate.status} · ${candidate.similarity}% title similarity`;
    item.append(link, meta);
    list.append(item);
  });
}

function renderStatusActions() {
  const target = document.getElementById("status-actions");
  target.replaceChildren();
  const allowed = new Set(getAllowedTransitions(complaint.id));
  const actions = [
    { status: "Under review", label: "Verify" },
    { status: "In progress", label: "Start work" },
    { status: "Needs information", label: "Request information" },
    { status: "Resolved", label: "Resolve" },
    { status: "Closed", label: "Close" },
    { status: "Rejected", label: "Reject" },
    { status: "Duplicate", label: "Mark duplicate" },
    { status: "Reopened", label: "Reopen" }
  ];
  actions.forEach(({ status, label }) => {
    const button = document.createElement("button");
    const enabled = allowed.has(status);
    const checklistComplete = Object.values(complaint.resolutionChecklist || {}).length === 4
      && Object.values(complaint.resolutionChecklist || {}).every(Boolean);
    const blockedByChecklist = status === "Resolved" && !checklistComplete;
    const reason = blockedByChecklist
      ? "Complete all four resolution checklist items before resolving."
      : enabled ? "" : `This complaint cannot move from ${complaint.status} to ${status}.`;
    button.className = status === "Resolved" ? "primary-button" : "secondary-button";
    button.type = "button";
    button.textContent = label;
    button.disabled = !enabled || blockedByChecklist;
    button.dataset.transitionBlocked = String(!enabled);
    button.title = reason;
    button.setAttribute("aria-label", enabled ? label : `${label}. Disabled: ${reason}`);
    button.addEventListener("click", () => openAction({ type: "status", status, label }));
    target.append(button);
  });

  const assign = document.getElementById("assign-action");
  const canAssign = ["Submitted", "Under review", "Assigned"].includes(complaint.status);
  const assignReason = `A ${complaint.status} complaint cannot be assigned.`;
  assign.disabled = !canAssign;
  assign.title = canAssign ? "" : assignReason;
  assign.setAttribute("aria-label", canAssign ? "Assign or reassign officer" : `Assign or reassign officer. Disabled: ${assignReason}`);
  assign.onclick = () => openAction({ type: "assign", label: "Assign officer" });

  const priority = document.getElementById("priority-action");
  const canChangePriority = !terminalStatuses.has(complaint.status);
  priority.disabled = !canChangePriority;
  priority.title = canChangePriority ? "" : "Priority cannot be changed for a closed, rejected, or duplicate complaint.";
  priority.onclick = () => openAction({ type: "priority", label: "Change priority" });
}

function render() {
  if (!complaint) {
    return;
  }
  document.getElementById("page-title").textContent = complaint.title;
  document.getElementById("detail-reference").textContent = complaint.reference;
  document.getElementById("detail-category").textContent = complaint.category;
  document.getElementById("detail-title").textContent = complaint.title;
  document.getElementById("detail-description").textContent = complaint.description;
  document.getElementById("detail-location").textContent = complaint.location || "Not recorded";
  document.getElementById("detail-assignee").textContent = complaint.assignedOfficer || "Unassigned";
  document.getElementById("detail-created").textContent = formatTime(complaint.createdAt);
  const sla = getSla(complaint);
  document.getElementById("detail-sla").textContent = `${formatAge(complaint)} · ${sla.label}`;

  const statusLabel = document.getElementById("detail-status");
  statusLabel.className = `status-label status-${complaint.status.toLowerCase().replaceAll(" ", "-")}`;
  statusLabel.textContent = complaint.status;
  const priorityLabel = document.getElementById("detail-priority");
  priorityLabel.className = `priority-label priority-${complaint.priority}`;
  priorityLabel.textContent = complaint.priority;

  const heading = document.querySelector(".page-heading");
  let badges = document.getElementById("detail-feature-badges");
  if (!badges) {
    badges = document.createElement("div");
    badges.id = "detail-feature-badges";
    badges.className = "detail-feature-badges";
    heading.append(badges);
  }
  badges.replaceChildren();
  if (complaint.escalated) {
    const badge = document.createElement("span");
    badge.className = "escalated-badge";
    badge.textContent = "Escalated";
    badges.append(badge);
  }
  const recurringBadge = createRecurringBadge(complaint.id);
  if (recurringBadge) badges.append(recurringBadge);
  if (isPossibleEmergency(complaint)) {
    const badge = document.createElement("span");
    badge.className = "emergency-badge";
    badge.textContent = "Possible emergency";
    badges.append(badge);
  }

  let emergency = document.getElementById("detail-emergency-banner");
  if (!emergency) {
    emergency = document.createElement("section");
    emergency.id = "detail-emergency-banner";
    emergency.setAttribute("role", "alert");
    const content = document.querySelector(".page-content");
    content.insertBefore(emergency, content.querySelector("#detail-error").nextSibling);
  }
  if (isPossibleEmergency(complaint)) {
    emergency.className = "emergency-banner";
    emergency.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = "Possible emergency";
    const notice = document.createElement("p");
    notice.textContent = emergencyText();
    emergency.append(title, notice);
    emergency.hidden = false;
    if (!complaint.emergencyReviewed) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = "I have reviewed this";
      button.addEventListener("click", () => openAction({ type: "emergency-review", label: "Emergency review" }));
      emergency.append(button);
    } else {
      const reviewed = document.createElement("p");
      reviewed.textContent = "Reviewed";
      emergency.append(reviewed);
    }
  } else {
    emergency.hidden = true;
  }

  mountComplaintWorkOrders(document.getElementById("work-order-panel"), complaint.id);
  mountRecurringComplaintDetails(document.getElementById("recurring-detail-panel"), complaint.id);
  mountComplaintDelayReasons(document.getElementById("delay-reasons-panel"), complaint.id);
  const submitTime = document.getElementById("detail-created").textContent;
  document.getElementById("detail-created").setAttribute("aria-label", `Submitted ${submitTime}`);
  renderHistory();
  renderCandidates();
  renderStatusActions();
  window.dispatchEvent(new CustomEvent("complaint-rendered", { detail: { complaintId: complaint.id } }));
}

function showActionError(message) {
  const error = document.getElementById("detail-dialog-error");
  error.textContent = message;
  error.hidden = false;
}

function openAction(action) {
  activeAction = action;
  dialog.returnFocus = document.activeElement;
  document.querySelector("#detail-reason-field label").textContent = "Reason";
  document.getElementById("detail-dialog-error").hidden = true;
  document.getElementById("detail-dialog-title").textContent = action.label;
  document.getElementById("detail-dialog-description").textContent =
    `Record this action for ${complaint.reference}.`;
  const fields = {
    reason: document.getElementById("detail-reason-field"),
    summary: document.getElementById("detail-summary-field"),
    message: document.getElementById("detail-message-field"),
    internalNote: document.getElementById("detail-internal-note-field"),
    survivor: document.getElementById("detail-survivor-field"),
    officer: document.getElementById("detail-officer-field"),
    priority: document.getElementById("detail-priority-field")
  };
  Object.values(fields).forEach((field) => {
    field.hidden = true;
    const control = field.querySelector("textarea, select");
    if (control) {
      control.value = "";
      control.required = false;
    }
  });

  if (action.type === "status") {
    if (["Rejected", "Duplicate", "Reopened"].includes(action.status)) {
      fields.reason.hidden = false;
      document.getElementById("detail-reason").required = true;
    }
    if (action.status === "Resolved") {
      fields.summary.hidden = false;
      document.getElementById("detail-summary").required = true;
    }
    if (action.status === "Needs information") {
      fields.message.hidden = false;
      document.getElementById("detail-message").required = true;
    }
    if (action.status === "Duplicate") {
      fields.survivor.hidden = false;
      const survivorSelect = document.getElementById("detail-survivor");
      survivorSelect.required = true;
      survivorSelect.replaceChildren(new Option("Choose a surviving complaint", ""));
      duplicateSurvivors.forEach((candidate) => survivorSelect.add(
        new Option(`${candidate.reference} — ${candidate.title}`, candidate.id)
      ));
    }
    fields.internalNote.hidden = false;
  } else if (action.type === "assign") {
    fields.officer.hidden = false;
    const select = document.getElementById("detail-officer");
    const choices = getOfficersForCategory(complaint.categoryId);
    select.replaceChildren(new Option("Choose an officer", ""));
    choices.forEach((candidate) => select.add(new Option(candidate.displayName, candidate.id)));
    if (complaint.assignedOfficerId) {
      select.value = complaint.assignedOfficerId;
    }
    select.required = true;
  } else if (action.type === "priority") {
    fields.priority.hidden = false;
    fields.reason.hidden = false;
    document.getElementById("detail-priority").value = complaint.priority;
    document.getElementById("detail-reason").required = true;
  } else if (action.type === "internal-note") {
    fields.internalNote.hidden = false;
    document.getElementById("detail-internal-note").required = true;
  } else if (action.type === "public-update") {
    fields.message.hidden = false;
    document.getElementById("detail-message").required = true;
  } else if (action.type === "escalate") {
    fields.reason.hidden = false;
    document.getElementById("detail-reason").required = true;
    document.getElementById("detail-dialog-description").textContent =
      `Escalate ${complaint.reference} for review by an officer assigned to this category. Minimum reason: 10 characters.`;
  } else if (action.type === "emergency-review") {
    fields.reason.hidden = false;
    document.getElementById("detail-reason").required = true;
    document.querySelector("#detail-reason-field label").textContent = "Review note";
  }

  document.getElementById("detail-dialog-submit").textContent = action.label;
  dialog.showModal();
  const firstVisible = dialog.querySelector("textarea:not([disabled]), select:not([disabled])");
  if (firstVisible) {
    firstVisible.focus();
  }
}

function saveAction(event) {
  event.preventDefault();
  if (!activeAction) {
    return;
  }
  const reason = document.getElementById("detail-reason").value.trim();
  const summary = document.getElementById("detail-summary").value.trim();
  const message = document.getElementById("detail-message").value.trim();
  const internalNote = document.getElementById("detail-internal-note").value.trim();
  const overdueBeforeAction = isComplaintOverdue(complaint.id);
  const actionType = activeAction.type;
  let statusChanged = false;

  try {
    if (activeAction.type === "status") {
      const payload = {};
      if (reason) {
        payload.reason = reason;
      }
      if (summary) {
        payload.summary = summary;
      }
      if (message) {
        payload.publicMessage = message;
      }
      if (internalNote) {
        payload.internalNote = internalNote;
      }
      if (activeAction.status === "Duplicate") {
        payload.duplicateOfId = document.getElementById("detail-survivor").value;
      }
      changeStatus(complaint.id, activeAction.status, payload);
      statusChanged = true;
    } else if (activeAction.type === "assign") {
      let current = getComplaint(complaint.id);
      if (current.status === "Submitted") {
        changeStatus(complaint.id, "Under review");
        statusChanged = true;
      }
      assignOfficer(complaint.id, document.getElementById("detail-officer").value);
    } else if (activeAction.type === "priority") {
      changePriority(
        complaint.id,
        document.getElementById("detail-priority").value,
        reason
      );
    } else if (activeAction.type === "internal-note") {
      addInternalNote(complaint.id, internalNote);
    } else if (activeAction.type === "public-update") {
      addPublicUpdate(complaint.id, message);
    } else if (activeAction.type === "escalate") {
      escalateComplaint(complaint.id, reason);
    } else if (activeAction.type === "emergency-review") {
      markEmergencyReviewed(complaint.id, reason);
    }

    feedback.textContent = `${activeAction.label} recorded.`;
    if (statusChanged) {
      const statusEvent = getLatestStatusEvent(complaint.id);
      if (statusEvent) {
        window.dispatchEvent(new CustomEvent("status-change-recorded", {
          detail: { complaintId: complaint.id, eventId: statusEvent.id }
        }));
      }
    }
    dialog.close();
    activeAction = null;
    loadComplaint();
    window.dispatchEvent(new Event("complaint-data-refresh"));
    content.focus();
    if (overdueBeforeAction && (statusChanged || actionType === "priority")) {
      openDelayReasonDialog(complaint.id, loadComplaint);
    }
  } catch (error) {
    showActionError(error.message || "The action could not be saved.");
  }
}

function loadComplaint() {
  if (!complaintId) {
    content.hidden = true;
    errorElement.textContent = "Complaint not found. The link does not include a complaint reference.";
    errorElement.hidden = false;
    return;
  }

  try {
    complaint = getComplaint(complaintId);
    if (!complaint) {
      content.hidden = true;
      document.getElementById("page-title").textContent = "Complaint not found";
      errorElement.textContent = "This complaint is not available in your assigned categories.";
      errorElement.hidden = false;
      return;
    }
    duplicateCandidates = getDuplicateCandidates(complaint.id);
    duplicateSurvivors = getDuplicateSurvivors(complaint.id);
    errorElement.hidden = true;
    content.hidden = false;
    render();
  } catch {
    content.hidden = true;
    errorElement.textContent = "Complaint details could not be loaded. Sign in again and retry.";
    errorElement.hidden = false;
  }
}

if (officer) {
  updateHeader();
  window.addEventListener("complaint-data-refresh", loadComplaint);
  const escalateButton = document.createElement("button");
  escalateButton.className = "secondary-button";
  escalateButton.type = "button";
  escalateButton.textContent = "Escalate for review";
  escalateButton.addEventListener("click", () => openAction({ type: "escalate", label: "Escalate for review" }));
  document.querySelector(".detail-actions.secondary-actions")?.append(escalateButton);
  document.getElementById("assign-action").addEventListener("click", () => openAction({
    type: "assign",
    label: "Assign or reassign officer"
  }));
  document.getElementById("priority-action").addEventListener("click", () => openAction({
    type: "priority",
    label: "Change priority"
  }));
  document.getElementById("internal-note-action").addEventListener("click", () => openAction({
    type: "internal-note",
    label: "Add internal note"
  }));
  document.getElementById("public-update-action").addEventListener("click", () => openAction({
    type: "public-update",
    label: "Add public update"
  }));
  form.addEventListener("submit", saveAction);
  dialog.addEventListener("close", () => {
    activeAction = null;
    const returnFocus = dialog.returnFocus;
    if (returnFocus?.isConnected && !returnFocus.disabled) returnFocus.focus();
    else content.focus();
  });
  document.getElementById("detail-dialog-cancel").addEventListener("click", () => dialog.close());
  document.getElementById("global-search").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = document.getElementById("global-search-input").value.trim();
    window.location.assign(`/officer/app.html#search?q=${encodeURIComponent(query)}`);
  });
  const categories = getCategories();
  document.getElementById("profile-categories").textContent = categories
    .filter((category) => officer.assignedCategoryIds.includes(category.id))
    .map((category) => category.name)
    .join(", ");
  loadComplaint();
}
