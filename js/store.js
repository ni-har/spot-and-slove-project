import { createSeedData, DATA_VERSION } from "./data.js";
import {
  CURRENCY_LABEL,
  RECURRING_ISSUE_DAYS,
  RECURRING_ISSUE_MIN_COUNT,
  SLA_COMPLIANCE_TARGET_PERCENT
} from "./config.js";

const STORAGE_KEY = `spot-and-solve-demo-v${DATA_VERSION}`;
const SESSION_KEY = "spot-and-solve-officer-session";
const terminalStatuses = new Set(["Resolved", "Closed", "Rejected", "Duplicate"]);
const allowedTransitions = {
  "Submitted": new Set(["Under review"]),
  "Under review": new Set(["Assigned", "Needs information", "Rejected", "Duplicate"]),
  "Assigned": new Set(["In progress", "Needs information", "Rejected", "Duplicate"]),
  "In progress": new Set(["Resolved", "Needs information", "Rejected", "Duplicate"]),
  "Needs information": new Set(["Under review"]),
  "Resolved": new Set(["Closed", "Reopened"]),
  "Closed": new Set(["Reopened"]),
  "Rejected": new Set(["Reopened"]),
  "Duplicate": new Set(),
  "Reopened": new Set(["Under review", "In progress"])
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizedText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === null) {
    const initialData = createSeedData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
    return initialData;
  }

  let data;
  try {
    data = JSON.parse(saved);
  } catch {
    throw new Error("Demo data could not be read. Use Reset demo data to restore it.");
  }
  if (data.version !== DATA_VERSION || !Array.isArray(data.complaints)) {
    const initialData = createSeedData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
    return initialData;
  }
  return data;
}

function writeData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function findOfficer(data, officerId) {
  return data.officers.find((officer) => officer.id === officerId) || null;
}

function getScopedComplaint(data, officer, complaintId) {
  const complaint = data.complaints.find((item) => item.id === complaintId);
  if (!complaint || !officer.assignedCategoryIds.includes(complaint.categoryId)) {
    return null;
  }
  return complaint;
}

function enrichComplaint(data, complaint) {
  const enriched = clone(complaint);
  if (enriched.messageDrafts) {
    enriched.messageDrafts = enriched.messageDrafts[getCurrentSession()?.officerId] || {};
  }
  return {
    ...enriched,
    category: data.categories.find((category) => category.id === complaint.categoryId)?.name || "Category unavailable",
    assignedOfficer: findOfficer(data, complaint.assignedOfficerId)?.displayName || null
  };
}

function currentActor(data) {
  const session = getCurrentSession();
  const officer = session ? findOfficer(data, session.officerId) : null;
  if (!officer || session.role !== "officer") {
    throw new Error("Officer session is missing. Sign in again.");
  }
  return officer;
}

function appendAudit(data, officer, action, complaint, details, timestamp, statusEventId = null) {
  data.audit_events.push({
    id: makeId("audit"),
    actor_id: officer.id,
    action,
    entity_type: "complaint",
    entity_id: complaint.id,
    status_event_id: statusEventId,
    details: details || {},
    timestamp
  });
}

function appendEntityAudit(data, officer, action, entityType, entityId, details, timestamp) {
  data.audit_events.push({
    id: makeId("audit"),
    actor_id: officer.id,
    action,
    entity_type: entityType,
    entity_id: entityId,
    status_event_id: null,
    details: details || {},
    timestamp
  });
}

function appendStatusChange(data, officer, complaint, newStatus, payload) {
  const timestamp = new Date().toISOString();
  if (complaint.status === "Needs information" && newStatus !== "Needs information"
    && complaint.slaPauseStartedAt) {
    complaint.slaPausedMs = (complaint.slaPausedMs || 0)
      + Math.max(0, Date.parse(timestamp) - Date.parse(complaint.slaPauseStartedAt));
    complaint.slaPauseStartedAt = null;
  } else if (newStatus === "Needs information" && complaint.status !== "Needs information") {
    complaint.slaPauseStartedAt = timestamp;
  }
  const reason = normalizedText(payload.reason);
  const publicMessage = normalizedText(payload.publicMessage)
    || (["Rejected", "Duplicate", "Reopened"].includes(newStatus) ? reason : null)
    || (newStatus === "Resolved" ? normalizedText(payload.summary) : null)
    || `Status changed to ${newStatus}.`;
  const internalNote = normalizedText(payload.internalNote);
  const statusEvent = {
    id: makeId("status-event"),
    complaint_id: complaint.id,
    old_status: complaint.status,
    new_status: newStatus,
    actor_id: officer.id,
    public_message: publicMessage,
    internal_note: internalNote,
    sla_due_at: newStatus === "Resolved" && getSlaDueAt(complaint) !== null
      ? new Date(getSlaDueAt(complaint)).toISOString()
      : null,
    timestamp
  };

  complaint.status_events.push(statusEvent);
  complaint.status = newStatus;
  complaint.updatedAt = timestamp;
  if (newStatus === "Duplicate") {
    complaint.duplicateOfId = payload.duplicateOfId;
  }
  if (internalNote) {
    complaint.internalNotes.push({
      id: makeId("note"),
      actor_id: officer.id,
      note: internalNote,
      timestamp
    });
  }
  appendAudit(
    data,
    officer,
    "status_changed",
    complaint,
    { old_status: statusEvent.old_status, new_status: newStatus },
    timestamp,
    statusEvent.id
  );
  return statusEvent;
}

// Front-end-only prototype: the team's real login and backend will replace this store.js.
// Browser storage is demo state, not a security boundary or an authoritative audit log.
export function initializeStore() {
  return readData().version;
}

export function resetDemoData() {
  const data = createSeedData();
  writeData(data);
  return { complaints: data.complaints.length, categories: data.categories.length };
}

export function loginOfficer(email, password) {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const candidate = readData().officers.find((officer) => (
    officer.email.toLowerCase() === normalizedEmail
      && officer.demoPassword
      && officer.demoPassword === password
  ));
  if (!candidate) {
    return { ok: false, error: "Email or password is incorrect." };
  }

  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    role: "officer",
    officerId: candidate.id
  }));
  return { ok: true, officerId: candidate.id };
}

export function getCurrentSession() {
  const value = sessionStorage.getItem(SESSION_KEY);
  if (!value) {
    return null;
  }
  try {
    const session = JSON.parse(value);
    return session && session.role === "officer" && typeof session.officerId === "string"
      ? session
      : null;
  } catch {
    return null;
  }
}

export function getCurrentOfficer() {
  const session = getCurrentSession();
  if (!session) {
    return null;
  }
  const officer = findOfficer(readData(), session.officerId);
  return officer && {
    id: officer.id,
    role: "officer",
    displayName: officer.displayName,
    assignedCategoryIds: [...officer.assignedCategoryIds]
  };
}

export function requireOfficer() {
  let officer;
  try {
    officer = getCurrentOfficer();
  } catch {
    window.location.replace("/officer-test-login.html");
    return null;
  }
  if (!officer) {
    window.location.replace("/officer-test-login.html");
    return null;
  }
  return officer;
}

export function logoutOfficer() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function getCategories() {
  return clone(readData().categories);
}

export function getComplaints(filters = {}) {
  const data = readData();
  const officer = currentActor(data);
  const safeFilters = filters && typeof filters === "object" ? filters : {};
  return data.complaints
    .filter((complaint) => officer.assignedCategoryIds.includes(complaint.categoryId))
    .filter((complaint) => !safeFilters.status || complaint.status === safeFilters.status)
    .filter((complaint) => !safeFilters.assignedToMe || complaint.assignedOfficerId === officer.id)
    .map((complaint) => enrichComplaint(data, complaint));
}

export function getComplaint(id) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  return complaint ? enrichComplaint(data, complaint) : null;
}

export function getSlaDueAt(complaint) {
  const dueAt = Date.parse(complaint?.dueAt || "");
  if (!Number.isFinite(dueAt)) return null;
  const pauseStartedAt = Date.parse(complaint.slaPauseStartedAt || "");
  const activePause = complaint.status === "Needs information" && Number.isFinite(pauseStartedAt)
    ? Math.max(0, Date.now() - pauseStartedAt)
    : 0;
  const pausedDuration = (complaint.slaPausedMs || 0) + activePause;
  return dueAt + pausedDuration;
}

export function getResolutionChecklist(id) {
  const complaint = getComplaint(id);
  return complaint ? clone(complaint.resolutionChecklist || {}) : null;
}

export function setResolutionChecklistItem(id, item, checked) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const allowedItems = new Set(["siteVisited", "workCompleted", "evidenceNoted", "residentInformed"]);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!allowedItems.has(item) || typeof checked !== "boolean") {
    throw new Error("Choose a valid resolution checklist item.");
  }
  if (!complaint.resolutionChecklist) {
    complaint.resolutionChecklist = {};
  }
  const timestamp = new Date().toISOString();
  complaint.resolutionChecklist[item] = checked;
  appendAudit(data, officer, "resolution_checklist_changed", complaint, { item, checked }, timestamp);
  writeData(data);
  return clone(complaint.resolutionChecklist);
}

export function getAllowedTransitions(id) {
  const complaint = getComplaint(id);
  return complaint ? [...(allowedTransitions[complaint.status] || [])] : [];
}

export function getOfficersForCategory(categoryId) {
  const data = readData();
  const officer = currentActor(data);
  if (!officer.assignedCategoryIds.includes(categoryId)) {
    return [];
  }
  return clone(data.officers
    .filter((candidate) => candidate.assignedCategoryIds.includes(categoryId))
    .map(({ id, displayName }) => ({ id, displayName })));
}

export function changePriority(id, priority, reason) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!["low", "normal", "high"].includes(priority)) {
    throw new Error("Choose a valid priority.");
  }
  const normalizedReason = normalizedText(reason);
  if (!normalizedReason || normalizedReason.length > 2000) {
    throw new Error("A priority override reason of 1 to 2000 characters is required.");
  }
  if (terminalStatuses.has(complaint.status)) {
    throw new Error("Priority cannot be changed for a closed, rejected, or duplicate complaint.");
  }

  const timestamp = new Date().toISOString();
  const oldPriority = complaint.priority;
  complaint.priority = priority;
  complaint.updatedAt = timestamp;
  appendAudit(
    data,
    officer,
    "priority_changed",
    complaint,
    { old_priority: oldPriority, new_priority: priority, reason: normalizedReason },
    timestamp
  );
  writeData(data);
  return enrichComplaint(data, complaint);
}

export function addPublicUpdate(id, message) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const normalizedMessage = normalizedText(message);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!normalizedMessage || normalizedMessage.length > 2000) {
    throw new Error("Enter a public update of 1 to 2000 characters.");
  }

  const timestamp = new Date().toISOString();
  const update = {
    id: makeId("public-update"),
    actor_id: officer.id,
    message: normalizedMessage,
    timestamp
  };
  if (!Array.isArray(complaint.public_updates)) {
    complaint.public_updates = [];
  }
  complaint.public_updates.push(update);
  complaint.updatedAt = timestamp;
  appendAudit(data, officer, "public_update_added", complaint, { update_id: update.id }, timestamp);
  writeData(data);
  return clone(update);
}

export function getDuplicateCandidates(id, limit = 5) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) {
    return [];
  }

  const ignoredWords = new Set(["a", "an", "and", "at", "by", "for", "in", "is", "near", "of", "on", "the", "to"]);
  const terms = (title) => new Set(
    title.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !ignoredWords.has(word)) || []
  );
  const complaintTerms = terms(complaint.title);
  return data.complaints
    .filter((candidate) => candidate.id !== complaint.id && candidate.categoryId === complaint.categoryId)
    .map((candidate) => {
      const candidateTerms = terms(candidate.title);
      const sharedTerms = [...complaintTerms].filter((word) => candidateTerms.has(word));
      const unionSize = new Set([...complaintTerms, ...candidateTerms]).size;
      return {
        candidate,
        score: unionSize ? sharedTerms.length / unionSize : 0,
        sharedTerms
      };
    })
    .filter((match) => match.sharedTerms.length > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.max(0, limit))
    .map(({ candidate, score }) => ({
      ...enrichComplaint(data, candidate),
      similarity: Math.round(score * 100)
    }));
}

export function getDuplicateSurvivors(id) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) {
    return [];
  }
  return data.complaints
    .filter((candidate) => (
      candidate.id !== complaint.id
        && candidate.categoryId === complaint.categoryId
        && candidate.status !== "Duplicate"
        && officer.assignedCategoryIds.includes(candidate.categoryId)
    ))
    .map((candidate) => enrichComplaint(data, candidate));
}

export function getAuditEvents(complaintId) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, complaintId);
  if (!complaint) {
    return [];
  }
  return clone(data.audit_events.filter((event) => event.entity_id === complaint.id));
}

export function changeStatus(id, newStatus, payload = {}) {
  const data = readData();
  const officer = currentActor(data);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    payload = {};
  }
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!allowedTransitions[complaint.status]?.has(newStatus)) {
    throw new Error(`This complaint cannot move from ${complaint.status} to ${newStatus}.`);
  }
  if (["Rejected", "Duplicate", "Reopened"].includes(newStatus)
    && (typeof payload.reason !== "string" || !payload.reason.trim())) {
    throw new Error(`A reason is required to set status to ${newStatus}.`);
  }
  if (newStatus === "Resolved"
    && (typeof payload.summary !== "string" || !payload.summary.trim())) {
    throw new Error("A resolution summary is required.");
  }
  if (newStatus === "Resolved"
    && !Object.values(complaint.resolutionChecklist || {}).every(Boolean)) {
    throw new Error("Complete every resolution checklist item before resolving this complaint.");
  }
  for (const field of ["reason", "summary", "publicMessage", "internalNote"]) {
    if (payload[field] !== undefined && payload[field] !== null
      && typeof payload[field] !== "string") {
      throw new Error(`${field} must be text.`);
    }
    if (typeof payload[field] === "string" && payload[field].length > 2000) {
      throw new Error(`${field} must be 2000 characters or fewer.`);
    }
  }
  if (newStatus === "Duplicate") {
    const survivor = getScopedComplaint(data, officer, payload.duplicateOfId);
    if (!survivor || survivor.id === complaint.id || survivor.categoryId !== complaint.categoryId) {
      throw new Error("Choose a different surviving complaint in the same assigned category.");
    }
  }

  appendStatusChange(data, officer, complaint, newStatus, payload);
  writeData(data);
  return enrichComplaint(data, complaint);
}

export function addInternalNote(id, noteText) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const note = typeof noteText === "string" ? noteText.trim() : "";
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!note || note.length > 2000) {
    throw new Error("Enter an internal note of 1 to 2000 characters.");
  }

  const timestamp = new Date().toISOString();
  const internalNote = {
    id: makeId("note"),
    actor_id: officer.id,
    note,
    timestamp
  };
  complaint.internalNotes.push(internalNote);
  appendAudit(data, officer, "internal_note_added", complaint, { note_id: internalNote.id }, timestamp);
  writeData(data);
  return clone(internalNote);
}

export function assignOfficer(id, assignedOfficerId) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  const assignee = findOfficer(data, assignedOfficerId);
  if (!assignee || !assignee.assignedCategoryIds.includes(complaint.categoryId)) {
    throw new Error("The selected officer is not assigned to this complaint category.");
  }
  if (!["Under review", "Assigned"].includes(complaint.status)) {
    throw new Error("Only complaints under review or already assigned can be assigned.");
  }

  const timestamp = new Date().toISOString();
  complaint.assignedOfficerId = assignee.id;
  complaint.updatedAt = timestamp;
  if (complaint.status === "Under review") {
    appendStatusChange(data, officer, complaint, "Assigned", {});
  }
  appendAudit(data, officer, "officer_assigned", complaint, { assigned_officer_id: assignee.id }, timestamp);
  data.notifications.push({
    id: makeId("notification"),
    officer_id: assignee.id,
    complaint_id: complaint.id,
    kind: "assignment",
    message: "A complaint in your assigned categories was assigned to you.",
    timestamp,
    read_at: null
  });
  writeData(data);
  return enrichComplaint(data, complaint);
}

export function getStats() {
  const data = readData();
  const officer = currentActor(data);
  const complaints = data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
  ));
  const now = Date.now();
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 0, 0, 0);
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
  const weekStartIso = weekStart.toISOString();

  return {
    new: complaints.filter((complaint) => complaint.status === "Submitted").length,
    assignedToMe: complaints.filter((complaint) => (
      complaint.assignedOfficerId === officer.id && !terminalStatuses.has(complaint.status)
    )).length,
    inProgress: complaints.filter((complaint) => complaint.status === "In progress").length,
    overdue: complaints.filter((complaint) => (
      complaint.status !== "Needs information"
        && getSlaDueAt(complaint) !== null
        && getSlaDueAt(complaint) < now
        && !terminalStatuses.has(complaint.status)
    )).length,
    resolvedThisWeek: complaints.reduce((count, complaint) => count + complaint.status_events.filter((event) => (
      event.new_status === "Resolved" && event.timestamp >= weekStartIso
    )).length, 0)
  };
}

export function getReportStats(range = "all") {
  const data = readData();
  const officer = currentActor(data);
  const now = Date.now();
  const days = range === "7d" ? 7 : range === "30d" ? 30 : null;
  const cutoff = days === null ? null : now - days * 24 * 60 * 60 * 1000;
  const inRange = (timestamp) => cutoff === null || Date.parse(timestamp) >= cutoff;
  const complaints = data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
      && inRange(complaint.createdAt)
  ));
  const allScopedComplaints = data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
  ));
  const resolutions = allScopedComplaints.flatMap((complaint) => (
    complaint.status_events
      .filter((event) => event.new_status === "Resolved" && inRange(event.timestamp))
      .map((event) => ({ complaint, event }))
  ));
  const reopenCount = allScopedComplaints.reduce((count, complaint) => count + complaint.status_events.filter((event) => (
    event.new_status === "Reopened" && inRange(event.timestamp)
  )).length, 0);
  const openComplaints = complaints
    .filter((complaint) => !terminalStatuses.has(complaint.status))
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt))
    .slice(0, 10)
    .map((complaint) => enrichComplaint(data, complaint));

  const categoryCounts = data.categories
    .filter((category) => officer.assignedCategoryIds.includes(category.id))
    .map((category) => ({
      category: category.name,
      count: complaints.filter((complaint) => complaint.categoryId === category.id).length
    }));
  const statusCounts = [...new Set(complaints.map((complaint) => complaint.status))]
    .sort()
    .map((status) => ({
      status,
      count: complaints.filter((complaint) => complaint.status === status).length
    }));

  const firstCreated = allScopedComplaints.reduce((first, complaint) => (
    !first || Date.parse(complaint.createdAt) < first ? Date.parse(complaint.createdAt) : first
  ), null);
  const rangeStart = cutoff === null ? firstCreated || now : cutoff;
  const firstWeek = new Date(rangeStart);
  firstWeek.setUTCHours(0, 0, 0, 0);
  firstWeek.setUTCDate(firstWeek.getUTCDate() - ((firstWeek.getUTCDay() + 6) % 7));
  const weeks = [];
  for (let weekStart = firstWeek.getTime(); weekStart <= now; weekStart += 7 * 24 * 60 * 60 * 1000) {
    const weekEnd = weekStart + 7 * 24 * 60 * 60 * 1000;
    const weekStartIso = new Date(weekStart).toISOString();
    const weekEndIso = new Date(weekEnd).toISOString();
    weeks.push({
      week: weekStartIso.slice(0, 10),
      label: new Date(weekStart).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }),
      newCount: allScopedComplaints.filter((complaint) => (
        complaint.createdAt >= weekStartIso
          && complaint.createdAt < weekEndIso
          && inRange(complaint.createdAt)
      )).length,
      resolvedCount: allScopedComplaints.reduce((count, complaint) => count + complaint.status_events.filter((event) => (
        event.new_status === "Resolved"
          && event.timestamp >= weekStartIso
          && event.timestamp < weekEndIso
          && inRange(event.timestamp)
      )).length, 0)
    });
  }

  const resolutionDurations = resolutions
    .map(({ complaint, event }) => Date.parse(event.timestamp) - Date.parse(complaint.createdAt))
    .filter((duration) => Number.isFinite(duration) && duration >= 0);
  const resolvedInCohort = new Set(complaints
    .filter((complaint) => complaint.status_events.some((event) => (
      event.new_status === "Resolved" && inRange(event.timestamp)
    )))
    .map((complaint) => complaint.id)).size;
  const overdueCount = complaints.filter((complaint) => (
    complaint.status !== "Needs information"
      && !terminalStatuses.has(complaint.status)
      && getSlaDueAt(complaint) !== null
      && getSlaDueAt(complaint) < now
  )).length;

  return {
    range,
    totalComplaints: complaints.length,
    averageResolutionHours: resolutionDurations.length
      ? resolutionDurations.reduce((total, duration) => total + duration, 0) / resolutionDurations.length / (60 * 60 * 1000)
      : null,
    resolutionRate: complaints.length ? resolvedInCohort / complaints.length * 100 : 0,
    reopenRate: resolutions.length ? reopenCount / resolutions.length * 100 : 0,
    overdueCount,
    categoryCounts,
    weeklyCounts: weeks,
    statusCounts,
    oldestOpen: openComplaints
  };
}

export function getNotifications() {
  const data = readData();
  const officer = currentActor(data);
  return clone(data.notifications.filter((notification) => {
    if (notification.officer_id !== officer.id || !notification.complaint_id) {
      return false;
    }
    const complaint = data.complaints.find((item) => item.id === notification.complaint_id);
    return complaint && officer.assignedCategoryIds.includes(complaint.categoryId) && !notification.read_at;
  }));
}

export function markNotificationRead(id) {
  const data = readData();
  const officer = currentActor(data);
  const notification = data.notifications.find((item) => item.id === id);
  if (!notification || notification.officer_id !== officer.id) {
    throw new Error("Notification was not found.");
  }
  if (notification.complaint_id) {
    const complaint = getScopedComplaint(data, officer, notification.complaint_id);
    if (!complaint) throw new Error("Notification is outside your assigned categories.");
    appendAudit(data, officer, "notification_marked_read", complaint, { notification_id: id }, new Date().toISOString());
  } else {
    appendEntityAudit(data, officer, "notification_marked_read", "notification", id, {}, new Date().toISOString());
  }
  notification.read_at = new Date().toISOString();
  writeData(data);
}

export function escalateComplaint(id, reason) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const normalizedReason = normalizedText(reason);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!normalizedReason || normalizedReason.length < 10 || normalizedReason.length > 2000) {
    throw new Error("Escalation reason must be at least 10 characters.");
  }
  if (!Array.isArray(complaint.escalations)) {
    complaint.escalations = [];
  }
  complaint.escalationEvents ||= [];
  if (complaint.escalations.some((item) => item.status === "open")) {
    throw new Error("This complaint already has an open escalation.");
  }
  const timestamp = new Date().toISOString();
  const escalation = {
    id: makeId("escalation"),
    complaint_id: complaint.id,
    officer_id: officer.id,
    reason: normalizedReason,
    status: "open",
    resolved_note: null,
    resolved_at: null,
    timestamp
  };
  complaint.escalations.push(escalation);
  complaint.escalationEvents.push({
    id: makeId("escalation-event"),
    escalation_id: escalation.id,
    complaint_id: complaint.id,
    event: "escalated",
    actor_id: officer.id,
    reason: normalizedReason,
    timestamp
  });
  complaint.escalated = true;
  complaint.updatedAt = timestamp;
  appendAudit(
    data,
    officer,
    "complaint_escalated",
    complaint,
    { escalation_id: escalation.id, reason: normalizedReason },
    timestamp
  );
  data.officers
    .filter((candidate) => (
      candidate.assignedCategoryIds.includes(complaint.categoryId)
    ))
    .forEach((candidate) => data.notifications.push({
      id: makeId("notification"),
      officer_id: candidate.id,
      complaint_id: complaint.id,
      kind: "escalation",
      message: `Complaint ${complaint.reference} was escalated for review.`,
      timestamp,
      read_at: null
    }));
  writeData(data);
  return clone(escalation);
}

export function getEscalations() {
  const data = readData();
  const officer = currentActor(data);
  return clone(data.complaints
    .filter((complaint) => (
      Array.isArray(complaint.escalations)
        && complaint.escalations.some((item) => item.status === "open")
        && officer.assignedCategoryIds.includes(complaint.categoryId)
    ))
    .flatMap((complaint) => complaint.escalations
      .filter((item) => item.status === "open")
      .map((item) => ({
        ...item,
        reference: complaint.reference,
        title: complaint.title,
        category: data.categories.find((category) => category.id === complaint.categoryId)?.name || ""
      }))));
}

export function resolveEscalation(id, note) {
  const data = readData();
  const officer = currentActor(data);
  const normalizedNote = normalizedText(note);
  if (!normalizedNote || normalizedNote.length > 2000) {
    throw new Error("A resolution note of 1 to 2000 characters is required.");
  }
  const complaint = data.complaints.find((item) => (
    item.escalations?.some((escalation) => escalation.id === id)
      && officer.assignedCategoryIds.includes(item.categoryId)
  ));
  if (!complaint) {
    throw new Error("Escalation was not found.");
  }
  const escalation = complaint.escalations.find((item) => item.id === id);
  if (!escalation || escalation.status !== "open") {
    throw new Error("This escalation is already resolved.");
  }

  const timestamp = new Date().toISOString();
  escalation.status = "resolved";
  escalation.resolved_note = normalizedNote;
  escalation.resolved_at = timestamp;
  complaint.escalationEvents ||= [];
  complaint.escalationEvents.push({
    id: makeId("escalation-event"),
    escalation_id: id,
    complaint_id: complaint.id,
    event: "resolved",
    actor_id: officer.id,
    note: normalizedNote,
    timestamp
  });
  if (!complaint.escalations.some((item) => item.status === "open")) {
    complaint.escalated = false;
  }
  appendAudit(
    data,
    officer,
    "escalation_resolved",
    complaint,
    { escalation_id: id, note: normalizedNote },
    timestamp
  );
  writeData(data);
  return clone(escalation);
}

export function markEmergencyReviewed(id, note) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const normalizedNote = normalizedText(note);
  if (!complaint) {
    throw new Error("Complaint was not found in your assigned categories.");
  }
  if (!normalizedNote || normalizedNote.length > 2000) {
    throw new Error("A review note of 1 to 2000 characters is required.");
  }
  const timestamp = new Date().toISOString();
  complaint.emergencyReviewed = true;
  complaint.emergencyReview = {
    id: makeId("emergency-review"),
    officer_id: officer.id,
    note: normalizedNote,
    timestamp
  };
  appendAudit(
    data,
    officer,
    "emergency_reviewed",
    complaint,
    { note: normalizedNote },
    timestamp
  );
  writeData(data);
  return clone(complaint.emergencyReview);
}

export function undoStatusChange(id, eventId) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  const lastEvent = complaint.status_events[complaint.status_events.length - 1];
  if (!lastEvent || lastEvent.id !== eventId || complaint.status !== lastEvent.new_status) {
    throw new Error("This status change can no longer be undone.");
  }
  const timestamp = new Date().toISOString();
  const reversedStatus = lastEvent.old_status || "Submitted";
  if (complaint.status === "Needs information" && reversedStatus !== "Needs information"
    && complaint.slaPauseStartedAt) {
    complaint.slaPausedMs = (complaint.slaPausedMs || 0)
      + Math.max(0, Date.parse(timestamp) - Date.parse(complaint.slaPauseStartedAt));
    complaint.slaPauseStartedAt = null;
  } else if (reversedStatus === "Needs information" && complaint.status !== "Needs information") {
    complaint.slaPauseStartedAt = timestamp;
  }
  const reversal = {
    id: makeId("status-event"),
    complaint_id: complaint.id,
    old_status: complaint.status,
    new_status: reversedStatus,
    actor_id: officer.id,
    public_message: "The previous status update was reversed.",
    internal_note: null,
    timestamp
  };
  complaint.status = reversedStatus;
  complaint.status_events.push(reversal);
  complaint.updatedAt = timestamp;
  appendAudit(data, officer, "status_change_undone", complaint, {
    reversed_event_id: eventId,
    old_status: lastEvent.new_status,
    new_status: reversedStatus
  }, timestamp, reversal.id);
  writeData(data);
  return { complaint: enrichComplaint(data, complaint), event: clone(reversal) };
}

export function getLatestStatusEvent(id) {
  const complaint = getComplaint(id);
  const event = complaint?.status_events.at(-1);
  return event ? clone(event) : null;
}

export function getComplaintDraft(id, kind) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  return clone(complaint.messageDrafts?.[officer.id]?.[kind]?.at(-1)?.text || "");
}

export function saveComplaintDraft(id, kind, text) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!["public", "internal"].includes(kind) || typeof text !== "string" || text.length > 2000) {
    throw new Error("Draft type or text is invalid.");
  }
  complaint.messageDrafts ||= {};
  complaint.messageDrafts[officer.id] ||= {};
  complaint.messageDrafts[officer.id][kind] ||= [];
  const timestamp = new Date().toISOString();
  complaint.messageDrafts[officer.id][kind].push({
    id: makeId("draft"),
    text,
    timestamp
  });
  appendAudit(data, officer, "message_draft_saved", complaint, { kind }, timestamp);
  writeData(data);
  return text;
}

export function toggleComplaintTag(id, tag, enabled) {
  const allowedTags = new Set(["Recurring", "Needs contractor", "Safety risk"]);
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!allowedTags.has(tag) || typeof enabled !== "boolean") {
    throw new Error("Choose a supported complaint tag.");
  }
  complaint.tags ||= [];
  complaint.tags = enabled
    ? [...new Set([...complaint.tags, tag])]
    : complaint.tags.filter((item) => item !== tag);
  const timestamp = new Date().toISOString();
  appendAudit(data, officer, "complaint_tag_changed", complaint, { tag, enabled }, timestamp);
  writeData(data);
  return [...complaint.tags];
}

export function setComplaintPinned(id, pinned) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (typeof pinned !== "boolean") throw new Error("Pinned state must be boolean.");
  complaint.pinnedBy ||= [];
  complaint.pinnedBy = pinned
    ? [...new Set([...complaint.pinnedBy, officer.id])]
    : complaint.pinnedBy.filter((id) => id !== officer.id);
  const timestamp = new Date().toISOString();
  appendAudit(data, officer, pinned ? "complaint_pinned" : "complaint_unpinned", complaint, {}, timestamp);
  writeData(data);
  return complaint.pinnedBy.includes(officer.id);
}

export function getPinnedComplaints() {
  const data = readData();
  const officer = currentActor(data);
  return data.complaints
    .filter((complaint) => officer.assignedCategoryIds.includes(complaint.categoryId)
      && complaint.pinnedBy?.includes(officer.id))
    .map((complaint) => enrichComplaint(data, complaint));
}

export function addRecentlyViewed(id) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  data.officerSettings ||= {};
  data.officerSettings[officer.id] ||= {};
  const timestamp = new Date().toISOString();
  const viewed = data.officerSettings[officer.id].recentlyViewed || [];
  data.officerSettings[officer.id].recentlyViewed = [
    { id, timestamp },
    ...viewed.filter((item) => item.id !== id)
  ].slice(0, 5);
  appendAudit(data, officer, "complaint_viewed", complaint, {}, timestamp);
  writeData(data);
  return getRecentlyViewed();
}

export function getRecentlyViewed() {
  const data = readData();
  const officer = currentActor(data);
  const ids = data.officerSettings?.[officer.id]?.recentlyViewed || [];
  return ids.map((item) => {
    const complaint = getScopedComplaint(data, officer, item.id);
    return complaint ? { ...enrichComplaint(data, complaint), viewedAt: item.timestamp } : null;
  }).filter(Boolean);
}

export function setHandoverNote(id, note) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const text = typeof note === "string" ? note.trim() : "";
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!text || text.length > 2000) throw new Error("Enter a handover note of 1 to 2000 characters.");
  complaint.handoverNotes ||= [];
  const timestamp = new Date().toISOString();
  const handover = { id: makeId("handover"), officer_id: officer.id, note: text, timestamp };
  complaint.handoverNotes.push(handover);
  appendAudit(data, officer, "case_handover_note_added", complaint, { handover_id: handover.id }, timestamp);
  writeData(data);
  return clone(handover);
}

export function setOfficerHandoverNote(note) {
  const data = readData();
  const officer = currentActor(data);
  const text = typeof note === "string" ? note.trim() : "";
  if (!text || text.length > 2000) throw new Error("Enter a handover note of 1 to 2000 characters.");
  data.officerSettings ||= {};
  data.officerSettings[officer.id] ||= {};
  const timestamp = new Date().toISOString();
  const notes = data.officerSettings[officer.id].handoverNotes || [];
  data.officerSettings[officer.id].handoverNotes = [...notes, {
    id: makeId("officer-handover"), officer_id: officer.id, note: text, timestamp
  }];
  appendEntityAudit(data, officer, "officer_handover_note_added", "officer", officer.id, {}, timestamp);
  writeData(data);
  return clone(data.officerSettings[officer.id].handoverNotes.at(-1));
}

export function getHandoverSummary() {
  const data = readData();
  const officer = currentActor(data);
  const open = data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
      && !terminalStatuses.has(complaint.status)
  ));
  return {
    officer: data.officerSettings?.[officer.id]?.handoverNotes?.at(-1)
      ? {
        ...clone(data.officerSettings[officer.id].handoverNotes.at(-1)),
        displayName: officer.displayName
      }
      : null,
    cases: open.map((complaint) => ({
      ...enrichComplaint(data, complaint),
      handover: complaint.handoverNotes?.at(-1)
        ? {
          ...clone(complaint.handoverNotes.at(-1)),
          displayName: findOfficer(data, complaint.handoverNotes.at(-1).officer_id)?.displayName || "Officer"
        }
        : null
    }))
  };
}

export function scheduleFieldVisit(id, visitAt, note = "") {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!Number.isFinite(Date.parse(visitAt)) || Date.parse(visitAt) < Date.now()) {
    throw new Error("Choose a valid future visit date and time.");
  }
  if (typeof note !== "string" || note.length > 1000) throw new Error("Visit note is too long.");
  const timestamp = new Date(visitAt).toISOString();
  complaint.visits ||= [];
  const visit = { id: makeId("visit"), officer_id: officer.id, visit_at: timestamp, note: note.trim(), created_at: new Date().toISOString() };
  complaint.visits.push(visit);
  appendAudit(data, officer, "field_visit_scheduled", complaint, { visit_id: visit.id }, visit.created_at);
  writeData(data);
  return clone(visit);
}

export function getTodayPlan() {
  const complaints = getComplaints();
  const today = new Date();
  const visits = complaints.flatMap((complaint) => (complaint.visits || [])
    .filter((visit) => new Date(visit.visit_at).toDateString() === today.toDateString())
    .map((visit) => ({ ...visit, complaint })));
  return {
    dueToday: complaints.filter((complaint) => (
      complaint.status !== "Needs information" && !terminalStatuses.has(complaint.status)
        && getSlaDueAt(complaint) !== null
        && new Date(getSlaDueAt(complaint)).toDateString() === today.toDateString()
    )),
    followUps: complaints.filter((complaint) => (
      complaint.status === "Needs information" && complaint.assignedOfficerId === getCurrentOfficer()?.id
    )),
    visits,
    waitingForResident: complaints.filter((complaint) => complaint.status === "Needs information")
  };
}

export function getDashboardLayout() {
  const officer = currentActor(readData());
  return clone(readData().officerSettings?.[officer.id]?.dashboardLayout || {
    statOrder: ["new", "assignedToMe", "inProgress", "overdue", "resolvedThisWeek"],
    hiddenStats: [],
    hiddenPanels: []
  });
}

export function saveDashboardLayout(layout) {
  const data = readData();
  const officer = currentActor(data);
  const allowedStats = new Set(["new", "assignedToMe", "inProgress", "overdue", "resolvedThisWeek"]);
  const allowedPanels = new Set(["today-plan-panel", "queue-preview"]);
  if (!layout || !Array.isArray(layout.statOrder)
    || layout.statOrder.some((item) => !allowedStats.has(item))
    || !Array.isArray(layout.hiddenStats)
    || layout.hiddenStats.some((item) => !allowedStats.has(item))
    || !Array.isArray(layout.hiddenPanels)
    || layout.hiddenPanels.some((item) => !allowedPanels.has(item))) {
    throw new Error("Dashboard layout is invalid.");
  }
  data.officerSettings ||= {};
  data.officerSettings[officer.id] ||= {};
  data.officerSettings[officer.id].dashboardLayout = clone(layout);
  appendEntityAudit(data, officer, "dashboard_layout_saved", "officer", officer.id, {}, new Date().toISOString());
  writeData(data);
  return clone(layout);
}

export function getAnnouncements() {
  const data = readData();
  const officer = currentActor(data);
  return clone((data.announcements || []).filter((announcement) => (
    !announcement.dismissedBy?.includes(officer.id)
  )));
}

export function getOnboardingSeen() {
  const data = readData();
  const officer = currentActor(data);
  return data.officerSettings?.[officer.id]?.onboardingSeen === true;
}

export function setOnboardingSeen() {
  const data = readData();
  const officer = currentActor(data);
  data.officerSettings ||= {};
  data.officerSettings[officer.id] ||= {};
  data.officerSettings[officer.id].onboardingSeen = true;
  appendEntityAudit(data, officer, "onboarding_completed", "officer", officer.id, {}, new Date().toISOString());
  writeData(data);
}

export function dismissAnnouncement(id) {
  const data = readData();
  const officer = currentActor(data);
  const announcement = data.announcements?.find((item) => item.id === id);
  if (!announcement) throw new Error("Announcement was not found.");
  announcement.dismissedBy ||= [];
  if (!announcement.dismissedBy.includes(officer.id)) announcement.dismissedBy.push(officer.id);
  appendEntityAudit(data, officer, "announcement_dismissed", "announcement", id, {}, new Date().toISOString());
  writeData(data);
}

export function getScopedSearchResults(query) {
  const data = readData();
  const officer = currentActor(data);
  const normalized = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!normalized) return [];
  const matches = (complaint) => {
    const terms = normalized.split(/\s+/).filter(Boolean);
    const noteText = (complaint.internalNotes || []).map((note) => note.note).join(" ");
    const publicText = (complaint.public_updates || []).map((update) => update.message).join(" ");
    const text = [
      complaint.reference,
      complaint.title,
      complaint.description,
      complaint.location,
      noteText,
      publicText
    ].map((value) => String(value || "").toLowerCase()).join(" ");
    return terms.every((term) => text.includes(term));
  };
  return data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
      && matches(complaint)
  )).map((complaint) => enrichComplaint(data, complaint));
}

export function getSearchPageResults(filters = {}) {
  const data = readData();
  const officer = currentActor(data);
  const safeFilters = filters && typeof filters === "object" ? filters : {};
  const query = typeof safeFilters.query === "string" ? safeFilters.query.trim().toLowerCase() : "";
  const categoryId = typeof safeFilters.categoryId === "string" ? safeFilters.categoryId : "";
  const status = typeof safeFilters.status === "string" ? safeFilters.status : "";
  const priority = typeof safeFilters.priority === "string" ? safeFilters.priority : "";
  const dateRange = ["7d", "30d", "90d", "all"].includes(safeFilters.dateRange)
    ? safeFilters.dateRange
    : "all";
  const sort = ["newest", "oldest", "priority", "mostOverdue"].includes(safeFilters.sort)
    ? safeFilters.sort
    : "newest";
  const assignedToMe = safeFilters.assignedToMe === true;
  const limit = Number.isInteger(safeFilters.limit)
    ? Math.min(100, Math.max(1, safeFilters.limit))
    : 10;
  const allowedStatuses = new Set([
    "Submitted", "Under review", "Assigned", "In progress", "Needs information",
    "Resolved", "Closed", "Rejected", "Duplicate", "Reopened"
  ]);
  if (categoryId && !officer.assignedCategoryIds.includes(categoryId)) {
    throw new Error("Category filter is outside your assigned categories.");
  }
  if (status && !allowedStatuses.has(status)) throw new Error("Choose a valid status filter.");
  if (priority && !["low", "normal", "high"].includes(priority)) {
    throw new Error("Choose a valid priority filter.");
  }
  const days = dateRange === "7d" ? 7 : dateRange === "30d" ? 30 : dateRange === "90d" ? 90 : null;
  const cutoff = days === null ? -Infinity : Date.now() - days * 86400000;
  const scoped = data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
      && (!categoryId || complaint.categoryId === categoryId)
      && (!status || complaint.status === status)
      && (!priority || complaint.priority === priority)
      && (!assignedToMe || complaint.assignedOfficerId === officer.id)
      && Date.parse(complaint.createdAt) >= cutoff
  ));
  const matchesQuery = (complaint) => {
    if (!query) return true;
    const text = [
      complaint.reference,
      complaint.title,
      complaint.description,
      complaint.location,
      ...(complaint.internalNotes || []).map((note) => note.note),
      ...(complaint.public_updates || []).map((update) => update.message)
    ].join(" ").toLowerCase();
    return query.split(/\s+/).filter(Boolean).every((term) => text.includes(term));
  };
  const matchingComplaints = scoped.filter(matchesQuery);
  const now = Date.now();
  const priorityOrder = { high: 3, normal: 2, low: 1 };
  const dueTime = (complaint) => (
    complaint.status === "Needs information" || terminalStatuses.has(complaint.status)
      ? Infinity
      : getSlaDueAt(complaint) ?? Infinity
  );
  matchingComplaints.sort((left, right) => {
    const leftCreated = Date.parse(left.createdAt) || 0;
    const rightCreated = Date.parse(right.createdAt) || 0;
    if (sort === "oldest") return leftCreated - rightCreated;
    if (sort === "priority") {
      return (priorityOrder[right.priority] || 0) - (priorityOrder[left.priority] || 0)
        || rightCreated - leftCreated;
    }
    if (sort === "mostOverdue") {
      const overdueDelta = (dueTime(left) < now ? now - dueTime(left) : 0)
        - (dueTime(right) < now ? now - dueTime(right) : 0);
      return overdueDelta || rightCreated - leftCreated;
    }
    return rightCreated - leftCreated;
  });
  const groups = new Map();
  matchingComplaints.forEach((complaint) => {
    const category = data.categories.find((item) => item.id === complaint.categoryId);
    if (!groups.has(complaint.categoryId)) {
      groups.set(complaint.categoryId, { categoryId: complaint.categoryId, category: category?.name || "", items: [] });
    }
    groups.get(complaint.categoryId).items.push(complaint);
  });
  const limitsByCategory = safeFilters.limitsByCategory && typeof safeFilters.limitsByCategory === "object"
    ? safeFilters.limitsByCategory
    : {};
  const complaintGroups = [...groups.values()]
    .sort((left, right) => left.category.localeCompare(right.category))
    .map((group) => {
      const groupLimit = Number.isInteger(limitsByCategory[group.categoryId])
        ? Math.max(1, limitsByCategory[group.categoryId])
        : limit;
      return {
        categoryId: group.categoryId,
        category: group.category,
        total: group.items.length,
        complaints: group.items.slice(0, groupLimit).map((complaint) => {
        const createdAt = Date.parse(complaint.createdAt);
        const dueAt = getSlaDueAt(complaint);
        const overdue = complaint.status !== "Needs information"
          && !terminalStatuses.has(complaint.status)
          && Number.isFinite(dueAt)
          && dueAt < now;
        const overdueDays = overdue ? Math.floor((now - dueAt) / 86400000) : 0;
        const sla = complaint.status === "Needs information"
          ? "SLA paused"
          : terminalStatuses.has(complaint.status)
            ? complaint.status
            : overdue
              ? overdueDays === 0
                ? "Overdue (less than 1 day)"
                : `${overdueDays} ${overdueDays === 1 ? "day" : "days"} overdue`
              : "On track";
        return {
          ...enrichComplaint(data, complaint),
          ageDays: Number.isFinite(createdAt) ? Math.max(0, Math.floor((now - createdAt) / 86400000)) : 0,
          slaText: sla
        };
        })
      };
    });
  const notes = query ? scoped.flatMap((complaint) => {
    const categoryName = data.categories.find((item) => item.id === complaint.categoryId)?.name || "";
    return [
      ...(complaint.internalNotes || []).map((note) => ({ ...note, visibility: "Internal note", text: note.note })),
      ...(complaint.public_updates || []).map((update) => ({ ...update, visibility: "Public update", text: update.message }))
    ]
      .filter((note) => query.split(/\s+/).filter(Boolean).every((term) => (
        String(note.text || "").toLowerCase().includes(term)
      )))
      .map((note) => ({
        id: note.id,
        complaintId: complaint.id,
        reference: complaint.reference,
        title: complaint.title,
        categoryId: complaint.categoryId,
        category: categoryName,
        status: complaint.status,
        priority: complaint.priority,
        visibility: note.visibility,
        text: note.text,
        timestamp: note.timestamp
      }));
  }) : [];
  return {
    query,
    totalComplaintCount: matchingComplaints.length,
    categoryCount: complaintGroups.length,
    complaintGroups,
    notes
  };
}

export function recordTransparencyUpdate(id, message) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > 2000) throw new Error("Enter a public explanation of 1 to 2000 characters.");
  complaint.public_updates ||= [];
  const timestamp = new Date().toISOString();
  const update = { id: makeId("public-update"), actor_id: officer.id, message: text, timestamp };
  complaint.public_updates.push(update);
  appendAudit(data, officer, "transparency_update_added", complaint, { update_id: update.id }, timestamp);
  writeData(data);
  return clone(update);
}

export function getQueuePreview() {
  return getComplaints()
    .filter((complaint) => !terminalStatuses.has(complaint.status))
    .sort((left, right) => (left.dueAt || "").localeCompare(right.dueAt || ""))
    .slice(0, 8)
    .map((complaint) => {
      const now = Date.now();
      const dueAt = getSlaDueAt(complaint);
      const createdAt = Date.parse(complaint.createdAt);
      const progress = complaint.status === "Needs information"
        ? "SLA paused"
        : (dueAt - now) <= 0
        ? "Overdue"
        : (dueAt > createdAt && (now - createdAt) / (dueAt - createdAt) >= 0.8)
          ? "Due soon"
          : "On track";
      return { ...complaint, sla: progress };
    });
}

function normalizedLocation(location) {
  return typeof location === "string"
    ? location.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    : "";
}

function recurringGroupKey(categoryId, location) {
  return `${categoryId}::${normalizedLocation(location)}`;
}

function isOpenComplaint(complaint) {
  return !terminalStatuses.has(complaint.status);
}

function buildRecurringGroups(data, officer) {
  const now = Date.now();
  const cutoff = now - RECURRING_ISSUE_DAYS * 86400000;
  const groups = new Map();
  data.complaints
    .filter((complaint) => (
      officer.assignedCategoryIds.includes(complaint.categoryId)
        && Date.parse(complaint.createdAt) >= cutoff
        && Date.parse(complaint.createdAt) <= now
        && normalizedLocation(complaint.location)
    ))
    .forEach((complaint) => {
      const key = recurringGroupKey(complaint.categoryId, complaint.location);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(complaint);
    });
  return [...groups.entries()]
    .filter(([, items]) => items.length >= RECURRING_ISSUE_MIN_COUNT)
    .map(([key, items]) => {
      const sorted = [...items].sort((left, right) => (
        Date.parse(left.createdAt) - Date.parse(right.createdAt)
      ));
      const firstCreatedAt = sorted[0].createdAt;
      const lastCreatedAt = sorted[sorted.length - 1].createdAt;
      return {
        key,
        categoryId: sorted[0].categoryId,
        category: data.categories.find((item) => item.id === sorted[0].categoryId)?.name || "",
        location: sorted[0].location.trim(),
        count: sorted.length,
        firstCreatedAt,
        lastCreatedAt,
        openCount: sorted.filter(isOpenComplaint).length,
        complaints: sorted.map((complaint) => enrichComplaint(data, complaint))
      };
    })
    .sort((left, right) => right.count - left.count || left.location.localeCompare(right.location));
}

export function getRecurringIssues() {
  const data = readData();
  const officer = currentActor(data);
  return clone(buildRecurringGroups(data, officer));
}

export function getRecurringIssueForComplaint(id) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) return null;
  const group = buildRecurringGroups(data, officer)
    .find((item) => item.key === recurringGroupKey(complaint.categoryId, complaint.location));
  return group ? clone(group) : null;
}

export function getRootCauseNotes(id) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  if (!complaint) return [];
  const key = recurringGroupKey(complaint.categoryId, complaint.location);
  return clone((data.recurringRootCauseNotes || [])
    .filter((item) => item.groupKey === key)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp)));
}

export function addRootCauseNote(id, noteText) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const text = normalizedText(noteText);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  const groupKey = recurringGroupKey(complaint.categoryId, complaint.location);
  if (!buildRecurringGroups(data, officer).some((item) => item.key === groupKey)) {
    throw new Error("Root-cause notes are available only for recurring locations.");
  }
  if (!text || text.length > 2000) {
    throw new Error("Enter a root-cause note of 1 to 2000 characters.");
  }
  const timestamp = new Date().toISOString();
  const item = {
    id: makeId("root-cause-note"),
    groupKey,
    categoryId: complaint.categoryId,
    location: complaint.location.trim(),
    complaintId: complaint.id,
    actorId: officer.id,
    note: text,
    timestamp
  };
  data.recurringRootCauseNotes ||= [];
  data.recurringRootCauseNotes.push(item);
  appendAudit(data, officer, "recurring_root_cause_note_added", complaint, {
    note_id: item.id,
    group_key: groupKey
  }, timestamp);
  writeData(data);
  return clone(item);
}

function workOrderIsOverdue(workOrder, now = Date.now()) {
  return workOrder.status !== "Completed"
    && Date.parse(`${workOrder.estimatedCompletionDate}T23:59:59.999`) < now;
}

function enrichWorkOrder(data, workOrder) {
  const complaint = data.complaints.find((item) => item.id === workOrder.complaintId);
  return {
    ...clone(workOrder),
    category: data.categories.find((item) => item.id === complaint?.categoryId)?.name || "",
    complaint: complaint ? enrichComplaint(data, complaint) : null
  };
}

function isValidDateOnly(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function getWorkOrderSettings() {
  currentActor(readData());
  return { currencyLabel: CURRENCY_LABEL };
}

export function getWorkOrders(filters = {}) {
  const data = readData();
  const officer = currentActor(data);
  const safeFilters = filters && typeof filters === "object" ? filters : {};
  return clone((data.workOrders || [])
    .filter((workOrder) => {
      const complaint = data.complaints.find((item) => item.id === workOrder.complaintId);
      return complaint && officer.assignedCategoryIds.includes(complaint.categoryId);
    })
    .filter((workOrder) => !safeFilters.status || workOrder.status === safeFilters.status)
    .filter((workOrder) => !safeFilters.categoryId
      || data.complaints.find((item) => item.id === workOrder.complaintId)?.categoryId === safeFilters.categoryId)
    .filter((workOrder) => !safeFilters.overdue || workOrderIsOverdue(workOrder))
    .map((workOrder) => enrichWorkOrder(data, workOrder)));
}

export function getWorkOrdersForComplaint(id) {
  const complaint = getComplaint(id);
  if (!complaint) return [];
  return getWorkOrders().filter((workOrder) => workOrder.complaintId === id);
}

export function saveWorkOrder(complaintId, values, workOrderId = null) {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, complaintId);
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("Work-order details are invalid.");
  }
  const contractor = normalizedText(values.contractor);
  const workType = normalizedText(values.workType);
  const startDate = typeof values.estimatedStartDate === "string" ? values.estimatedStartDate : "";
  const completionDate = typeof values.estimatedCompletionDate === "string"
    ? values.estimatedCompletionDate
    : "";
  const notes = typeof values.notes === "string" ? values.notes.trim() : "";
  const status = values.status;
  const allowedStatuses = new Set(["Draft", "Issued", "In progress", "Completed"]);
  if (!contractor || contractor.length > 160) {
    throw new Error("Enter a contractor or team name of 1 to 160 characters.");
  }
  if (!workType || workType.length > 160) {
    throw new Error("Enter a work type of 1 to 160 characters.");
  }
  if (!isValidDateOnly(startDate)) {
    throw new Error("Enter a valid estimated start date.");
  }
  if (!isValidDateOnly(completionDate)) {
    throw new Error("Enter a valid estimated completion date.");
  }
  if (completionDate < startDate) {
    throw new Error("Estimated completion date cannot be before the start date.");
  }
  const cost = values.estimatedCost === "" || values.estimatedCost === null
    || values.estimatedCost === undefined
    ? null
    : Number(values.estimatedCost);
  if (cost !== null && (!Number.isFinite(cost) || cost < 0)) {
    throw new Error("Estimated cost must be a non-negative number.");
  }
  if (!allowedStatuses.has(status) || notes.length > 2000) {
    throw new Error("Choose a valid work-order status and keep notes under 2000 characters.");
  }

  data.workOrders ||= [];
  let workOrder = workOrderId
    ? data.workOrders.find((item) => item.id === workOrderId)
    : null;
  if (workOrderId && (!workOrder || workOrder.complaintId !== complaint.id)) {
    throw new Error("Work order was not found for this complaint.");
  }
  const timestamp = new Date().toISOString();
  const oldStatus = workOrder?.status || null;
  if (!workOrder) {
    const year = new Date().getFullYear();
    const matchingNumbers = data.workOrders
      .map((item) => new RegExp(`^WO-${year}-(\\d{4})$`).exec(item.number)?.[1])
      .filter(Boolean)
      .map(Number);
    const nextNumber = Math.max(0, ...matchingNumbers) + 1;
    workOrder = {
      id: makeId("work-order"),
      complaintId: complaint.id,
      number: `WO-${year}-${String(nextNumber).padStart(4, "0")}`,
      createdBy: officer.id,
      createdAt: timestamp,
      history: []
    };
    data.workOrders.push(workOrder);
  }
  const previousValues = workOrder.contractor ? {
    contractor: workOrder.contractor,
    workType: workOrder.workType,
    estimatedStartDate: workOrder.estimatedStartDate,
    estimatedCompletionDate: workOrder.estimatedCompletionDate,
    estimatedCost: workOrder.estimatedCost,
    notes: workOrder.notes,
    status: workOrder.status
  } : null;
  Object.assign(workOrder, {
    contractor,
    workType,
    estimatedStartDate: startDate,
    estimatedCompletionDate: completionDate,
    estimatedCost: cost,
    notes,
    status
  });
  const historyEvent = {
    id: makeId("work-order-event"),
    actorId: officer.id,
    action: oldStatus ? "updated" : "created",
    oldStatus,
    newStatus: status,
    before: previousValues,
    after: {
      contractor,
      workType,
      estimatedStartDate: startDate,
      estimatedCompletionDate: completionDate,
      estimatedCost: cost,
      notes,
      status
    },
    timestamp
  };
  workOrder.history ||= [];
  workOrder.history.push(historyEvent);
  complaint.updatedAt = timestamp;
  appendAudit(data, officer, "work_order_saved", complaint, {
    work_order_id: workOrder.id,
    number: workOrder.number,
    action: historyEvent.action,
    history_event_id: historyEvent.id,
    old_status: oldStatus,
    new_status: status,
    changed_fields: Object.keys(historyEvent.after).filter((key) => (
      historyEvent.before?.[key] !== historyEvent.after[key]
    ))
  }, timestamp);
  if (status === "Completed" && !complaint.resolutionChecklist?.workCompleted) {
    complaint.resolutionChecklist ||= {};
    complaint.resolutionChecklist.workCompleted = true;
    appendAudit(data, officer, "resolution_checklist_changed", complaint, {
      item: "workCompleted",
      checked: true,
      work_order_id: workOrder.id
    }, timestamp);
  }
  writeData(data);
  return enrichWorkOrder(data, workOrder);
}

export function recordDelayReason(id, reason, otherNote = "") {
  const data = readData();
  const officer = currentActor(data);
  const complaint = getScopedComplaint(data, officer, id);
  const allowedReasons = new Set([
    "Waiting for contractor",
    "Weather",
    "Material shortage",
    "Waiting for resident",
    "Other"
  ]);
  const note = typeof otherNote === "string" ? otherNote.trim() : "";
  if (!complaint) throw new Error("Complaint was not found in your assigned categories.");
  if (!allowedReasons.has(reason)) throw new Error("Choose a valid delay reason.");
  if (reason === "Other" && (!note || note.length > 500)) {
    throw new Error("Enter an explanation of 1 to 500 characters for Other.");
  }
  if (reason !== "Other" && note) {
    throw new Error("Only the Other reason can include an explanation.");
  }
  const dueAt = getSlaDueAt(complaint);
  const timestamp = new Date().toISOString();
  const daysOverdueAtRecord = dueAt === null
    ? 0
    : Math.max(0, (Date.now() - dueAt) / 86400000);
  const record = {
    id: makeId("delay-reason"),
    complaintId: complaint.id,
    reason,
    otherNote: note,
    officerId: officer.id,
    timestamp,
    daysOverdueAtRecord: Number(daysOverdueAtRecord.toFixed(2))
  };
  data.delayReasons ||= [];
  data.delayReasons.push(record);
  appendAudit(data, officer, "delay_reason_recorded", complaint, {
    delay_reason_id: record.id,
    reason,
    other_note: note,
    days_overdue_at_record: record.daysOverdueAtRecord
  }, timestamp);
  writeData(data);
  return clone(record);
}

export function getDelayReasons(id) {
  const data = readData();
  const officer = currentActor(data);
  if (id) {
    const complaint = getScopedComplaint(data, officer, id);
    if (!complaint) return [];
  }
  return clone((data.delayReasons || [])
    .filter((item) => {
      if (id && item.complaintId !== id) return false;
      const complaint = data.complaints.find((candidate) => candidate.id === item.complaintId);
      return complaint && officer.assignedCategoryIds.includes(complaint.categoryId);
    })
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
    .map((item) => ({
      ...item,
      officerName: findOfficer(data, item.officerId)?.displayName || "Officer"
    })));
}

export function getOverdueWithoutDelayReasonCount() {
  const data = readData();
  const officer = currentActor(data);
  const reasons = data.delayReasons || [];
  const now = Date.now();
  return data.complaints.filter((complaint) => (
    officer.assignedCategoryIds.includes(complaint.categoryId)
      && isOpenComplaint(complaint)
      && complaint.status !== "Needs information"
      && getSlaDueAt(complaint) !== null
      && getSlaDueAt(complaint) < now
      && !reasons.some((item) => item.complaintId === complaint.id)
  )).length;
}

export function getDelayReasonStats(startDate = "", endDate = "") {
  const data = readData();
  const officer = currentActor(data);
  const start = startDate ? Date.parse(`${startDate}T00:00:00`) : -Infinity;
  const end = endDate ? Date.parse(`${endDate}T23:59:59.999`) : Infinity;
  if (!Number.isFinite(start) && start !== -Infinity) throw new Error("Start date is invalid.");
  if (!Number.isFinite(end) && end !== Infinity) throw new Error("End date is invalid.");
  if (start > end) throw new Error("Start date must not be after the end date.");
  const scoped = (data.delayReasons || []).filter((item) => {
    const complaint = data.complaints.find((candidate) => candidate.id === item.complaintId);
    const timestamp = Date.parse(item.timestamp);
    return complaint
      && officer.assignedCategoryIds.includes(complaint.categoryId)
      && timestamp >= start
      && timestamp <= end;
  });
  const reasons = [
    "Waiting for contractor",
    "Weather",
    "Material shortage",
    "Waiting for resident",
    "Other"
  ];
  return reasons.map((reason) => {
    const entries = scoped.filter((item) => item.reason === reason);
    const average = entries.length
      ? entries.reduce((sum, item) => sum + Number(item.daysOverdueAtRecord || 0), 0) / entries.length
      : 0;
    return {
      reason,
      count: entries.length,
      averageDaysOverdue: Number(average.toFixed(2)),
      entries: clone(entries)
    };
  });
}

export function isComplaintOverdue(id) {
  const complaint = getComplaint(id);
  return Boolean(complaint
    && isOpenComplaint(complaint)
    && complaint.status !== "Needs information"
    && getSlaDueAt(complaint) !== null
    && getSlaDueAt(complaint) < Date.now());
}

function pausedMillisecondsThrough(complaint, endTimestamp) {
  const end = Date.parse(endTimestamp);
  if (!Number.isFinite(end)) return 0;
  let pauseStarted = null;
  let paused = 0;
  const events = [...(complaint.status_events || [])]
    .filter((event) => Date.parse(event.timestamp) <= end)
    .sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp));
  events.forEach((event) => {
    const timestamp = Date.parse(event.timestamp);
    if (event.new_status === "Needs information" && pauseStarted === null) {
      pauseStarted = timestamp;
    } else if (pauseStarted !== null && event.new_status !== "Needs information") {
      paused += Math.max(0, timestamp - pauseStarted);
      pauseStarted = null;
    }
  });
  if (pauseStarted !== null) paused += Math.max(0, end - pauseStarted);
  return paused;
}

function weekLabel(timestamp) {
  const date = new Date(timestamp);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return `Week of ${date.toISOString().slice(0, 10)}`;
}

function slaGroupLabel(data, complaint, event, groupBy) {
  if (groupBy === "category") {
    return data.categories.find((category) => category.id === complaint.categoryId)?.name || "Category unavailable";
  }
  if (groupBy === "priority") return complaint.priority || "Unspecified";
  if (groupBy === "status") return event.old_status || "Submitted";
  if (groupBy === "officer") return findOfficer(data, complaint.assignedOfficerId)?.displayName || "Unassigned";
  if (groupBy === "week") return weekLabel(event.timestamp);
  if (groupBy === "month") return event.timestamp.slice(0, 7);
  if (groupBy === "location") return normalizedLocation(complaint.location) || "Not recorded";
  if (groupBy === "workOrderType") {
    const workOrder = (data.workOrders || [])
      .filter((item) => item.complaintId === complaint.id)
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0];
    return workOrder?.workType || "No work order";
  }
  return "Unspecified";
}

export function getSlaComplianceReport(filters = {}) {
  const data = readData();
  const officer = currentActor(data);
  const safeFilters = filters && typeof filters === "object" ? filters : {};
  const allowedRanges = new Set(["7d", "30d", "90d", "all"]);
  const allowedGroups = new Set([
    "category", "priority", "status", "officer", "week", "month", "workOrderType", "location"
  ]);
  const range = allowedRanges.has(safeFilters.range) ? safeFilters.range : "all";
  const groupBy = allowedGroups.has(safeFilters.groupBy) ? safeFilters.groupBy : "category";
  const categoryId = typeof safeFilters.categoryId === "string" ? safeFilters.categoryId : "";
  const priority = typeof safeFilters.priority === "string" ? safeFilters.priority : "";
  if (categoryId && !officer.assignedCategoryIds.includes(categoryId)) {
    throw new Error("Category filter is outside your assigned categories.");
  }
  if (priority && !["low", "normal", "high"].includes(priority)) {
    throw new Error("Choose a valid priority filter.");
  }
  if (groupBy === "workOrderType") {
    const hasOrders = (data.workOrders || []).some((item) => {
      const complaint = data.complaints.find((candidate) => candidate.id === item.complaintId);
      return complaint && officer.assignedCategoryIds.includes(complaint.categoryId);
    });
    if (!hasOrders) throw new Error("Work-order type grouping is unavailable without work orders.");
  }
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const cutoff = days === null ? -Infinity : Date.now() - days * 86400000;
  const resolvedRecords = [];
  data.complaints
    .filter((complaint) => (
      officer.assignedCategoryIds.includes(complaint.categoryId)
        && (!categoryId || complaint.categoryId === categoryId)
        && (!priority || complaint.priority === priority)
    ))
    .forEach((complaint) => {
      (complaint.status_events || [])
        .filter((event) => (
          event.new_status === "Resolved"
            && Date.parse(event.timestamp) >= cutoff
            && Date.parse(event.timestamp) <= Date.now()
            && Number.isFinite(Date.parse(event.timestamp))
        ))
        .forEach((event) => {
          const resolvedAt = Date.parse(event.timestamp);
          const pausedMs = pausedMillisecondsThrough(complaint, event.timestamp);
          const targetAt = Number.isFinite(Date.parse(event.sla_due_at || ""))
            ? Date.parse(event.sla_due_at)
            : Date.parse(complaint.dueAt || "") + pausedMs;
          const createdAt = Date.parse(complaint.createdAt);
          const elapsedDays = Number.isFinite(createdAt)
            ? Math.max(0, (resolvedAt - createdAt - pausedMs) / 86400000)
            : 0;
          resolvedRecords.push({
            group: slaGroupLabel(data, complaint, event, groupBy),
            withinTarget: Number.isFinite(targetAt) && resolvedAt <= targetAt,
            daysToResolve: elapsedDays,
            pausedDays: pausedMs / 86400000
          });
        });
    });
  const grouped = new Map();
  resolvedRecords.forEach((record) => {
    if (!grouped.has(record.group)) grouped.set(record.group, []);
    grouped.get(record.group).push(record);
  });
  const summarize = (records, group = "") => {
    const totalResolved = records.length;
    const withinTarget = records.filter((item) => item.withinTarget).length;
    const breached = totalResolved - withinTarget;
    const compliancePercent = totalResolved ? withinTarget / totalResolved * 100 : 0;
    const averageDaysToResolve = totalResolved
      ? records.reduce((total, item) => total + item.daysToResolve, 0) / totalResolved
      : 0;
    return {
      group,
      totalResolved,
      withinTarget,
      breached,
      compliancePercent: Number(compliancePercent.toFixed(1)),
      targetLabel: compliancePercent >= SLA_COMPLIANCE_TARGET_PERCENT ? "Meets target" : "Below target",
      averageDaysToResolve: Number(averageDaysToResolve.toFixed(1)),
      pausedDays: Number(records.reduce((total, item) => total + item.pausedDays, 0).toFixed(1))
    };
  };
  const groups = [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([group, records]) => summarize(records, group));
  const summary = summarize(resolvedRecords);
  return {
    range,
    categoryId,
    priority,
    groupBy,
    targetPercent: SLA_COMPLIANCE_TARGET_PERCENT,
    workOrderTypesExist: (data.workOrders || []).some((item) => {
      const complaint = data.complaints.find((candidate) => candidate.id === item.complaintId);
      return complaint && officer.assignedCategoryIds.includes(complaint.categoryId);
    }),
    summary: {
      compliancePercent: summary.compliancePercent,
      totalResolved: summary.totalResolved,
      breached: summary.breached,
      averageDaysToResolve: summary.averageDaysToResolve
    },
    groups
  };
}
