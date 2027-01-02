import {
  dismissAnnouncement,
  getAnnouncements,
  getDashboardLayout,
  getPinnedComplaints,
  getQueuePreview,
  getStats,
  getTodayPlan,
  saveDashboardLayout,
  getOverdueWithoutDelayReasonCount
} from "../store.js";
import { createEmpty, createLink, createPanel } from "./dom.js";

export function renderDashboard(container) {
  const stats = getStats();
  const layout = getDashboardLayout();
  const cardLabels = {
    new: ["New", stats.new],
    assignedToMe: ["Assigned to me", stats.assignedToMe],
    inProgress: ["In progress", stats.inProgress],
    overdue: ["Overdue", stats.overdue],
    resolvedThisWeek: ["Resolved this week", stats.resolvedThisWeek]
  };
  const grid = document.createElement("section");
  grid.className = "stats-grid";
  grid.setAttribute("aria-label", "Complaint overview");
  layout.statOrder.filter((key) => !layout.hiddenStats.includes(key)).forEach((key) => {
    const link = document.createElement("a");
    link.className = "stat-card";
    link.href = key === "overdue"
      ? "/officer/complaint-status.html?tab=overdue"
      : "/officer/complaint-status.html";
    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = cardLabels[key][0];
    const value = document.createElement("strong");
    value.className = "stat-value";
    value.textContent = String(cardLabels[key][1]);
    link.append(label, value);
    grid.append(link);
  });
  const reasonsLink = document.createElement("a");
  reasonsLink.className = "stat-card";
  reasonsLink.href = "#delays";
  const reasonsLabel = document.createElement("span");
  reasonsLabel.className = "stat-label";
  reasonsLabel.textContent = "Overdue without a reason";
  const reasonsValue = document.createElement("strong");
  reasonsValue.className = "stat-value";
  reasonsValue.textContent = String(getOverdueWithoutDelayReasonCount());
  reasonsLink.append(reasonsLabel, reasonsValue);
  grid.append(reasonsLink);
  container.append(grid);

  const announcement = getAnnouncements()[0];
  if (announcement) {
    const panel = createPanel("Announcement");
    panel.classList.add("announcement-banner");
    const message = document.createElement("p");
    message.textContent = announcement.message;
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "secondary-button";
    dismiss.textContent = "Dismiss";
    dismiss.addEventListener("click", () => {
      try {
        dismissAnnouncement(announcement.id);
        panel.remove();
      } catch (error) {
        message.textContent = error.message;
      }
    });
    panel.append(message, dismiss);
    container.append(panel);
  }

  const planLink = document.createElement("a");
  planLink.className = "secondary-button";
  planLink.href = "#today";
  planLink.textContent = "Open today's plan";
  container.append(planLink);

  if (!layout.hiddenPanels.includes("today-plan-panel")) {
    const plan = getTodayPlan();
    const planPanel = createPanel("Today's plan", "Items needing attention today.");
    [
      ["Due today", plan.dueToday],
      ["Follow-ups", plan.followUps],
      ["Visits today", plan.visits.map((visit) => visit.complaint)],
      ["Waiting for resident reply", plan.waitingForResident]
    ].forEach(([title, items]) => {
      const section = document.createElement("section");
      const h3 = document.createElement("h3");
      h3.textContent = `${title} (${items.length})`;
      section.append(h3);
      if (items.length) items.forEach((item) => section.append(createLink(item)));
      else section.append(createEmpty("Nothing scheduled."));
      planPanel.append(section);
    });
    container.append(planPanel);
  }

  if (!layout.hiddenPanels.includes("queue-preview")) {
    const queuePanel = createPanel("Queue preview", "Open complaints in your assigned categories.");
    const rows = getQueuePreview();
    if (!rows.length) queuePanel.append(createEmpty("No open complaints."));
    else {
      const table = document.createElement("div");
      table.className = "queue-wrap";
      const list = document.createElement("ul");
      rows.forEach((item) => {
        const li = document.createElement("li");
        li.append(createLink(item), document.createTextNode(` · ${item.status} · ${item.sla}`));
        list.append(li);
      });
      table.append(list);
      queuePanel.append(table);
    }
    container.append(queuePanel);
  }

  const pinned = getPinnedComplaints();
  const pinnedPanel = createPanel("Pinned complaints", "Your personal watchlist.");
  if (!pinned.length) pinnedPanel.append(createEmpty("No complaints are pinned."));
  else {
    const list = document.createElement("ul");
    pinned.forEach((item) => {
      const li = document.createElement("li");
      li.append(createLink(item));
      list.append(li);
    });
    pinnedPanel.append(list);
  }
  container.append(pinnedPanel);

  const customize = document.createElement("button");
  customize.type = "button";
  customize.className = "secondary-button";
  customize.textContent = "Customize dashboard";
  const dialog = document.createElement("dialog");
  dialog.className = "action-dialog";
  dialog.setAttribute("aria-labelledby", "routed-layout-title");
  const dialogForm = document.createElement("form");
  dialogForm.method = "dialog";
  const title = document.createElement("h2");
  title.id = "routed-layout-title";
  title.textContent = "Dashboard layout";
  const orderList = document.createElement("ol");
  const panels = document.createElement("div");
  const buttons = document.createElement("div");
  buttons.className = "dialog-actions";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "secondary-button";
  reset.textContent = "Reset layout";
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "primary-button";
  save.value = "save";
  save.textContent = "Save layout";
  buttons.append(reset, save);
  dialogForm.append(title, orderList, panels, buttons);
  dialog.append(dialogForm);
  document.body.append(dialog);
  dialog.addEventListener("close", () => customize.focus());
  let draft = JSON.parse(JSON.stringify(layout));
  function buildControls() {
    orderList.replaceChildren();
    draft.statOrder.forEach((key, index) => {
      const item = document.createElement("li");
      item.className = "layout-row";
      const name = document.createElement("span");
      name.textContent = cardLabels[key][0];
      const visible = document.createElement("input");
      visible.type = "checkbox";
      visible.checked = !draft.hiddenStats.includes(key);
      visible.setAttribute("aria-label", `Show ${cardLabels[key][0]}`);
      visible.addEventListener("change", () => {
        draft.hiddenStats = visible.checked ? draft.hiddenStats.filter((value) => value !== key)
          : [...new Set([...draft.hiddenStats, key])];
      });
      const up = document.createElement("button");
      up.type = "button";
      up.className = "small-button";
      up.textContent = "Move up";
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        [draft.statOrder[index - 1], draft.statOrder[index]] = [draft.statOrder[index], draft.statOrder[index - 1]];
        buildControls();
      });
      const down = document.createElement("button");
      down.type = "button";
      down.className = "small-button";
      down.textContent = "Move down";
      down.disabled = index === draft.statOrder.length - 1;
      down.addEventListener("click", () => {
        [draft.statOrder[index + 1], draft.statOrder[index]] = [draft.statOrder[index], draft.statOrder[index + 1]];
        buildControls();
      });
      item.append(visible, name, up, down);
      orderList.append(item);
    });
    panels.replaceChildren();
    ["today-plan-panel", "queue-preview"].forEach((id) => {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !draft.hiddenPanels.includes(id);
      checkbox.addEventListener("change", () => {
        draft.hiddenPanels = checkbox.checked ? draft.hiddenPanels.filter((value) => value !== id)
          : [...new Set([...draft.hiddenPanels, id])];
      });
      label.append(checkbox, document.createTextNode(`Show ${id === "queue-preview" ? "queue preview" : "today's plan"}`));
      panels.append(label);
    });
  }
  buildControls();
  customize.addEventListener("click", () => {
    draft = JSON.parse(JSON.stringify(getDashboardLayout()));
    buildControls();
    dialog.showModal();
  });
  reset.addEventListener("click", () => {
    draft = {
      statOrder: ["new", "assignedToMe", "inProgress", "overdue", "resolvedThisWeek"],
      hiddenStats: [],
      hiddenPanels: []
    };
    buildControls();
  });
  dialogForm.addEventListener("submit", (event) => {
    if (event.submitter?.value !== "save") return;
    event.preventDefault();
    try {
      saveDashboardLayout(draft);
      dialog.close();
      window.location.reload();
    } catch (error) {
      title.textContent = error.message;
    }
  });
  container.prepend(customize);
}
