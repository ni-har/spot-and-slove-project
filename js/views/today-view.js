import { getTodayPlan } from "../store.js";
import { createEmpty, createLink, createPanel } from "./dom.js";

export function renderToday(container) {
  const plan = getTodayPlan();
  const lists = [
    ["Due today", plan.dueToday],
    ["Follow-ups", plan.followUps],
    ["Waiting for resident reply", plan.waitingForResident],
    ["Visits today", plan.visits.map((visit) => visit.complaint)]
  ];
  lists.forEach(([title, items]) => {
    const panel = createPanel(title, `${items.length} item${items.length === 1 ? "" : "s"}`);
    if (!items.length) panel.append(createEmpty("Nothing scheduled."));
    else {
      const list = document.createElement("ul");
      items.forEach((item) => {
        const li = document.createElement("li");
        li.append(createLink(item));
        list.append(li);
      });
      panel.append(list);
    }
    container.append(panel);
  });
}
