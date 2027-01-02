export function renderHelp(container) {
  const panel = document.createElement("section");
  panel.className = "dashboard-panel";
  panel.innerHTML = "<div class=\"panel-heading\"><div><h2>Keyboard shortcuts</h2><p>Shortcuts are inactive while typing in a form field.</p></div></div>";
  const list = document.createElement("ul");
  [
    ["Ctrl + K / Cmd + K", "Open command palette"],
    ["/", "Focus search"],
    ["g, then d", "Open Dashboard"],
    ["g, then c", "Open Complaint status"],
    ["g, then n", "Open Notifications"],
    ["?", "Show this shortcuts dialog"],
    ["Esc", "Close dialogs"]
  ].forEach(([key, description]) => {
    const item = document.createElement("li");
    item.textContent = `${key}: ${description}`;
    list.append(item);
  });
  panel.append(list);
  const tour = document.createElement("button");
  tour.type = "button";
  tour.className = "secondary-button";
  tour.textContent = "Show onboarding tour again";
  tour.addEventListener("click", () => window.dispatchEvent(new Event("show-onboarding-tour")));
  panel.append(tour);
  const emergency = document.createElement("p");
  emergency.textContent = "For emergencies, use local emergency channels.";
  panel.append(emergency);
  container.append(panel);
}
