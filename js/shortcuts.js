const shortcutRows = [
  ["Ctrl + K / Cmd + K", "Open command palette"],
  ["/", "Focus global search"],
  ["g, then d", "Dashboard"],
  ["g, then c", "Complaint status"],
  ["g, then n", "Notifications"],
  ["?", "Keyboard shortcuts"],
  ["Esc", "Close dialogs"]
];
let previousFocus = null;
let pendingGo = false;
let goTimer = 0;

function typingTarget(target) {
  return target instanceof HTMLElement && (
    target.isContentEditable || target.matches("input, textarea, select, [role='textbox']")
  );
}

function openShortcuts() {
  let dialog = document.getElementById("keyboard-shortcuts-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "keyboard-shortcuts-dialog";
    dialog.className = "action-dialog";
    dialog.setAttribute("aria-labelledby", "shortcuts-title");
    const form = document.createElement("form");
    form.method = "dialog";
    const title = document.createElement("h2");
    title.id = "shortcuts-title";
    title.textContent = "Keyboard shortcuts";
    const list = document.createElement("ul");
    shortcutRows.forEach(([key, text]) => {
      const item = document.createElement("li");
      item.textContent = `${key}: ${text}`;
      list.append(item);
    });
    const close = document.createElement("button");
    close.type = "submit";
    close.className = "primary-button";
    close.textContent = "Close";
    form.append(title, list, close);
    dialog.append(form);
    document.body.append(dialog);
    dialog.addEventListener("close", () => previousFocus?.focus());
  }
  previousFocus = document.activeElement;
  dialog.showModal();
  dialog.querySelector("button")?.focus();
}

export function initializeShortcuts() {
  document.getElementById("show-shortcuts")?.addEventListener("click", openShortcuts);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const openDialog = document.querySelector("dialog[open]");
      if (openDialog) {
        event.preventDefault();
        openDialog.close();
        return;
      }
    }
    if (document.querySelector("dialog[open]")) return;
    if (typingTarget(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "?") {
      event.preventDefault();
      openShortcuts();
      return;
    }
    if (event.key === "/") {
      event.preventDefault();
      document.getElementById("global-search-input")?.focus();
      return;
    }
    if (pendingGo) {
      pendingGo = false;
      window.clearTimeout(goTimer);
      const routes = { d: "dashboard", c: "complaints", n: "notifications" };
      if (routes[event.key.toLowerCase()]) {
        window.location.assign(`/officer/app.html#${routes[event.key.toLowerCase()]}`);
      }
      return;
    }
    if (event.key.toLowerCase() === "g") {
      pendingGo = true;
      goTimer = window.setTimeout(() => { pendingGo = false; }, 1500);
    }
  });
}
