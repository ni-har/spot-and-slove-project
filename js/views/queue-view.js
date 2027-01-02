import {
  changeStatus,
  getAllowedTransitions,
  getComplaints,
  getCurrentOfficer,
  getEscalations,
  resolveEscalation,
  getRecurringIssues,
  getSlaDueAt,
  getLatestStatusEvent,
  setComplaintPinned
} from "../store.js";
import { createEmpty, createLink, createPanel, createTable } from "./dom.js";
import { openDelayReasonDialog } from "../delay-reasons.js";

const tags = ["", "Recurring", "Needs contractor", "Safety risk", "Recurring location"];

export function renderQueue(container) {
  let complaints = getComplaints();
  const officer = getCurrentOfficer();
  const controls = document.createElement("div");
  controls.className = "queue-controls";
  const search = document.createElement("input");
  search.className = "form-control";
  search.type = "search";
  search.placeholder = "Search reference or title";
  search.setAttribute("aria-label", "Search complaints");
  const tagFilter = document.createElement("select");
  tagFilter.className = "form-control";
  tagFilter.setAttribute("aria-label", "Filter by tag");
  tags.forEach((tag) => tagFilter.add(new Option(tag || "All tags", tag)));
  const layoutToggle = document.createElement("div");
  layoutToggle.className = "density-toggle";
  const tableButton = document.createElement("button");
  tableButton.type = "button";
  tableButton.className = "density-button";
  tableButton.textContent = "Table";
  tableButton.setAttribute("aria-pressed", "true");
  const boardButton = document.createElement("button");
  boardButton.type = "button";
  boardButton.className = "density-button";
  boardButton.textContent = "Kanban board";
  boardButton.setAttribute("aria-pressed", "false");
  layoutToggle.append(tableButton, boardButton);
  controls.append(search, tagFilter, layoutToggle);
  const panel = createPanel("Complaint status", "Use the table or keyboard-accessible board. Board cards move only along permitted status transitions.");
  panel.append(controls);
  const content = document.createElement("div");
  content.id = "routed-queue-content";
  panel.append(content);
  container.append(panel);
  {
    const escalationPanel = createPanel("Escalations", "Open escalations for complaints in your assigned categories.");
    const openEscalations = getEscalations();
    if (!openEscalations.length) escalationPanel.append(createEmpty("No open escalations."));
    openEscalations.forEach((item) => {
      const row = document.createElement("article");
      row.className = "escalation-item";
      const link = document.createElement("a");
      link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(item.complaint_id)}`;
      link.textContent = `${item.reference} — ${item.title}`;
      const reason = document.createElement("p");
      reason.textContent = item.reason;
      const label = document.createElement("label");
      label.textContent = "Resolution note";
      const note = document.createElement("textarea");
      note.className = "form-control";
      note.required = true;
      note.setAttribute("aria-label", `Resolution note for ${item.reference}`);
      const resolve = document.createElement("button");
      resolve.type = "button";
      resolve.className = "secondary-button";
      resolve.textContent = "Resolve escalation";
      resolve.addEventListener("click", () => {
        try {
          resolveEscalation(item.id, note.value);
          renderQueue(container);
        } catch (error) {
          note.setCustomValidity(error.message);
          note.reportValidity();
        }
      });
      label.append(note);
      row.append(link, reason, label, resolve);
      escalationPanel.append(row);
    });
    container.append(escalationPanel);
  }

  let mode = "table";
  function render() {
    const query = search.value.trim().toLowerCase();
    const tag = tagFilter.value;
    const recurringById = new Map();
    getRecurringIssues().forEach((issue) => {
      issue.complaints.forEach((item) => recurringById.set(item.id, issue));
    });
    const recurringIds = new Set(recurringById.keys());
    const filtered = complaints.filter((item) => (
      (!query || item.reference.toLowerCase().includes(query) || item.title.toLowerCase().includes(query))
        && (!tag || (tag === "Recurring location"
          ? recurringIds.has(item.id)
          : item.tags?.includes(tag)))
    ));
    content.replaceChildren();
    if (mode === "table") {
      if (!filtered.length) {
        content.append(createEmpty("No complaints match this view."));
        return;
      }
      content.append(createTable(
        ["Reference", "Complaint", "Category", "Priority", "Status", "SLA", "Tags", "Location pattern", "Delay reason", "Watchlist"],
        filtered.map((item) => {
          const pin = document.createElement("button");
          pin.type = "button";
          pin.className = "small-button";
          const isPinned = item.pinnedBy?.includes(officer.id) || false;
          pin.textContent = isPinned ? "Pinned" : "Pin";
          pin.addEventListener("click", (event) => {
            event.stopPropagation();
            setComplaintPinned(item.id, !isPinned);
            complaints = getComplaints();
            render();
          });
          const due = getSlaDueAt(item);
          const sla = item.status === "Needs information" ? "SLA paused"
            : !due ? "No target" : due <= Date.now() ? "Overdue" : "On track";
          const issue = recurringById.get(item.id) || null;
          const recurringBadge = document.createElement("span");
          recurringBadge.className = "status-label";
          recurringBadge.textContent = issue ? `Recurring location · ${issue.count} in 30 days` : "";
          const delayButton = document.createElement("button");
          delayButton.type = "button";
          delayButton.className = "small-button";
          delayButton.textContent = "Delay reason";
          delayButton.dataset.delayFor = item.id;
          const overdue = item.status !== "Needs information"
            && !["Resolved", "Closed", "Rejected", "Duplicate"].includes(item.status)
            && due !== null && due <= Date.now();
          delayButton.hidden = !overdue;
          delayButton.addEventListener("click", () => openDelayReasonDialog(item.id, () => {
            complaints = getComplaints();
            render();
          }));
          return [
            createLink(item), item.title, item.category, item.priority, item.status, sla,
            (item.tags || []).join(", "), issue ? recurringBadge : "", delayButton, pin
          ];
        })
      ));
    } else {
      const statuses = ["Submitted", "Under review", "Assigned", "In progress", "Needs information", "Resolved", "Closed", "Rejected", "Duplicate", "Reopened"];
      const board = document.createElement("div");
      board.className = "kanban-board";
      statuses.forEach((status) => {
        const column = document.createElement("section");
        column.className = "kanban-column dashboard-panel";
        const heading = document.createElement("h2");
        heading.textContent = `${status} (${filtered.filter((item) => item.status === status).length})`;
        column.append(heading);
        filtered.filter((item) => item.status === status).forEach((item) => {
          const card = document.createElement("article");
          card.className = "kanban-card";
          card.append(createLink(item));
          const priority = document.createElement("span");
          priority.className = `priority-label priority-${item.priority}`;
          priority.textContent = item.priority;
          const due = getSlaDueAt(item);
          const sla = document.createElement("span");
          sla.className = "target-label";
          sla.textContent = item.status === "Needs information" ? "SLA paused"
            : due && due < Date.now() ? "Overdue" : "On track";
          const issue = recurringById.get(item.id) || null;
          const recurringBadge = document.createElement("span");
          recurringBadge.className = "status-label";
          recurringBadge.textContent = issue ? `Recurring location · ${issue.count} in 30 days` : "";
          const label = document.createElement("label");
          label.textContent = "Move to";
          const move = document.createElement("select");
          move.className = "form-control";
          move.setAttribute("aria-label", `Move ${item.reference} to status`);
          move.add(new Option("Choose status", ""));
          getAllowedTransitions(item.id).forEach((next) => move.add(new Option(next, next)));
          const checklist = item.resolutionChecklist || {};
          if (getAllowedTransitions(item.id).includes("Resolved")
            && !["siteVisited", "workCompleted", "evidenceNoted", "residentInformed"].every((key) => checklist[key])) {
            const disabledResolve = new Option("Resolved — complete checklist on detail page first", "Resolved");
            disabledResolve.disabled = true;
            move.add(disabledResolve);
          }
          move.addEventListener("change", () => {
            if (!move.value) return;
            const overdueBeforeMove = item.status !== "Needs information"
              && !["Resolved", "Closed", "Rejected", "Duplicate"].includes(item.status)
              && due !== null && due <= Date.now();
            const requiredReason = ["Rejected", "Duplicate", "Reopened"].includes(move.value);
            let reason = "";
            if (requiredReason) {
              reason = window.prompt(`Reason required to move to ${move.value}:`) || "";
              if (!reason.trim()) {
                move.value = "";
                return;
              }
            }
            if (move.value === "Needs information") {
              reason = window.prompt("Enter the public information request for the resident:") || "";
              if (!reason.trim()) {
                move.value = "";
                return;
              }
            }
            const summary = move.value === "Resolved" ? window.prompt("Resolution summary:") || "" : "";
            try {
              changeStatus(item.id, move.value, {
                reason: requiredReason ? reason : "",
                publicMessage: move.value === "Needs information" ? reason : undefined,
                summary
              });
              const statusEvent = getLatestStatusEvent(item.id);
              if (statusEvent) {
                window.dispatchEvent(new CustomEvent("status-change-recorded", {
                  detail: { complaintId: item.id, eventId: statusEvent.id }
                }));
              }
              complaints = getComplaints();
              render();
              if (overdueBeforeMove) {
                openDelayReasonDialog(item.id, () => {
                  complaints = getComplaints();
                  render();
                });
              }
            } catch (error) {
              window.alert(error.message);
              move.value = "";
            }
          });
          label.append(move);
          card.append(priority, sla);
          if (issue) card.append(recurringBadge);
          if (due && due < Date.now() && item.status !== "Needs information") {
            const delayButton = document.createElement("button");
            delayButton.type = "button";
            delayButton.className = "small-button";
            delayButton.textContent = "Delay reason";
            delayButton.dataset.delayFor = item.id;
            delayButton.addEventListener("click", () => openDelayReasonDialog(item.id, () => {
              complaints = getComplaints();
              render();
            }));
            card.append(delayButton);
          }
          card.append(label);
          column.append(card);
        });
        board.append(column);
      });
      content.append(board);
    }
  }

  search.addEventListener("input", render);
  tagFilter.addEventListener("change", render);
  tableButton.addEventListener("click", () => {
    mode = "table";
    tableButton.setAttribute("aria-pressed", "true");
    boardButton.setAttribute("aria-pressed", "false");
    render();
  });
  boardButton.addEventListener("click", () => {
    mode = "board";
    tableButton.setAttribute("aria-pressed", "false");
    boardButton.setAttribute("aria-pressed", "true");
    render();
  });
  render();
}
