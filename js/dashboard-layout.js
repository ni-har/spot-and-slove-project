import { getDashboardLayout, saveDashboardLayout } from "./store.js";

const statKeyById = {
  "stat-new": "new",
  "stat-assigned": "assignedToMe",
  "stat-in-progress": "inProgress",
  "stat-overdue": "overdue",
  "stat-resolved": "resolvedThisWeek"
};

function applyLayout(layout) {
  const grid = document.querySelector(".stats-grid");
  const cards = [...grid.querySelectorAll(".stat-card")];
  const cardByKey = new Map(cards.map((card) => [
    statKeyById[card.querySelector(".stat-value")?.id],
    card
  ]));
  layout.statOrder.forEach((key) => {
    const card = cardByKey.get(key);
    if (card) grid.append(card);
  });
  cards.forEach((card) => {
    const key = statKeyById[card.querySelector(".stat-value")?.id];
    card.hidden = layout.hiddenStats.includes(key);
  });
  document.getElementById("today-plan-panel").hidden = layout.hiddenPanels.includes("today-plan-panel");
  document.getElementById("queue-preview").hidden = layout.hiddenPanels.includes("queue-preview");
}

function initialize() {
  const layout = getDashboardLayout();
  applyLayout(layout);
  const heading = document.querySelector(".page-heading");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary-button";
  button.textContent = "Customize dashboard";
  heading.append(button);

  const dialog = document.createElement("dialog");
  dialog.className = "action-dialog";
  dialog.setAttribute("aria-labelledby", "layout-title");
  dialog.innerHTML = '<form method="dialog"><h2 id="layout-title">Dashboard layout</h2><p>Show, hide, or reorder your stat cards and panels.</p><div id="layout-controls" class="layout-controls"></div><div class="dialog-actions"><button class="secondary-button" type="button" id="layout-reset">Reset layout</button><button class="secondary-button" value="cancel">Cancel</button><button class="primary-button" type="submit" value="save">Save layout</button></div></form>';
  document.body.append(dialog);
  dialog.addEventListener("close", () => button.focus());
  const controls = dialog.querySelector("#layout-controls");

  function renderControls(current) {
    controls.replaceChildren();
    current.statOrder.forEach((key, index) => {
      const row = document.createElement("div");
      row.className = "layout-row";
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !current.hiddenStats.includes(key);
      checkbox.addEventListener("change", () => {
        current.hiddenStats = checkbox.checked
          ? current.hiddenStats.filter((item) => item !== key)
          : [...new Set([...current.hiddenStats, key])];
      });
      label.append(checkbox, document.createTextNode(key));
      const earlier = document.createElement("button");
      earlier.type = "button";
      earlier.className = "small-button";
      earlier.textContent = "Move up";
      earlier.disabled = index === 0;
      earlier.addEventListener("click", () => {
        [current.statOrder[index - 1], current.statOrder[index]] = [current.statOrder[index], current.statOrder[index - 1]];
        renderControls(current);
      });
      const later = document.createElement("button");
      later.type = "button";
      later.className = "small-button";
      later.textContent = "Move down";
      later.disabled = index === current.statOrder.length - 1;
      later.addEventListener("click", () => {
        [current.statOrder[index + 1], current.statOrder[index]] = [current.statOrder[index], current.statOrder[index + 1]];
        renderControls(current);
      });
      row.append(label, earlier, later);
      controls.append(row);
    });
    ["today-plan-panel", "queue-preview"].forEach((id) => {
      const label = document.createElement("label");
      label.className = "layout-panel-toggle";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !current.hiddenPanels.includes(id);
      checkbox.addEventListener("change", () => {
        current.hiddenPanels = checkbox.checked
          ? current.hiddenPanels.filter((item) => item !== id)
          : [...new Set([...current.hiddenPanels, id])];
      });
      label.append(checkbox, document.createTextNode(`Show ${id === "queue-preview" ? "queue preview" : "today's plan"}`));
      controls.append(label);
    });
  }

  let draft = JSON.parse(JSON.stringify(layout));
  renderControls(draft);
  button.addEventListener("click", () => {
    draft = JSON.parse(JSON.stringify(getDashboardLayout()));
    renderControls(draft);
    dialog.showModal();
  });
  dialog.querySelector("#layout-reset").addEventListener("click", () => {
    draft = {
      statOrder: ["new", "assignedToMe", "inProgress", "overdue", "resolvedThisWeek"],
      hiddenStats: [],
      hiddenPanels: []
    };
    renderControls(draft);
  });
  dialog.querySelector("form").addEventListener("submit", (event) => {
    if (event.submitter?.value !== "save") return;
    event.preventDefault();
    try {
      const saved = saveDashboardLayout(draft);
      applyLayout(saved);
      dialog.close();
    } catch (error) {
      const message = document.createElement("p");
      message.className = "error-state";
      message.textContent = error.message;
      controls.append(message);
    }
  });
}

if (document.getElementById("stat-new")) initialize();
