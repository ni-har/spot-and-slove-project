import { getScopedSearchResults } from "./store.js";

let previousFocus = null;
let activeIndex = 0;
let results = [];

function createPalette() {
  const dialog = document.createElement("dialog");
  dialog.id = "command-palette";
  dialog.className = "command-palette";
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "palette-title");
  dialog.innerHTML = `
    <h2 id="palette-title" class="sr-only">Command palette</h2>
    <div class="palette-search-wrap">
      <label for="palette-search">Search pages and complaints</label>
      <input id="palette-search" class="form-control" role="combobox" aria-controls="palette-results"
        aria-autocomplete="list" aria-expanded="true" autocomplete="off">
    </div>
    <div id="palette-live" class="sr-only" aria-live="polite"></div>
    <ul id="palette-results" class="palette-results" role="listbox"></ul>
    <div class="palette-footer"><span>Up/Down move</span><span>Enter open</span><span>Esc close</span></div>`;
  document.body.append(dialog);
  return dialog;
}

function openPalette() {
  const dialog = document.getElementById("command-palette") || createPalette();
  previousFocus = document.activeElement;
  dialog.showModal();
  const input = dialog.querySelector("#palette-search");
  input.value = "";
  input.focus();
  updateResults("");
}

function closePalette() {
  const dialog = document.getElementById("command-palette");
  if (dialog?.open) {
    dialog.close();
    previousFocus?.focus();
  }
}

function updateResults(query) {
  const dialog = document.getElementById("command-palette");
  const input = dialog.querySelector("#palette-search");
  const list = dialog.querySelector("#palette-results");
  const live = dialog.querySelector("#palette-live");
  const normalized = query.trim().toLowerCase();
  const searchAction = normalized
    ? [{
      label: `Search results for "${query.trim()}"`,
      url: `/officer/app.html#search?q=${encodeURIComponent(query.trim())}`,
      group: "Actions",
      searchQuery: true
    }]
    : [];
  const pages = [
    ["Dashboard", "/officer/app.html#dashboard"],
    ["Complaint board", "/officer/app.html#complaints"],
    ["Report analysis", "/officer/app.html#analysis"],
    ["Work orders", "/officer/app.html#work-orders"],
    ["Recurring issues", "/officer/app.html#recurring"],
    ["Delay reasons", "/officer/app.html#delays"],
    ["Today's plan", "/officer/app.html#today"],
    ["Shift handover", "/officer/app.html#handover"],
    ["Notifications", "/officer/app.html#notifications"],
    ["Reports centre", "/officer/app.html#reports"],
    ["Weekly summary", "/officer/app.html#weekly"],
    ["SLA compliance", "/officer/app.html#sla"],
    ["Busiest days", "/officer/app.html#busiest"],
    ["Help and shortcuts", "/officer/app.html#help"],
    ["Search results", "/officer/app.html#search"]
  ].filter(([label]) => !normalized || label.toLowerCase().includes(normalized));
  const complaints = normalized ? getScopedSearchResults(normalized).slice(0, 8) : [];
  const actions = [
    ["Show overdue complaints", "/officer/complaint-status.html?tab=overdue"],
    ["Show escalated complaints", "/officer/complaint-status.html?tab=escalated"],
    ["Full search results", "/officer/app.html#search"]
  ].filter(([label]) => !normalized || label.toLowerCase().includes(normalized));

  results = [
    ...searchAction,
    ...pages.map(([label, url]) => ({ label, url, group: "Pages" })),
    ...complaints.map((item) => ({
      label: `${item.reference} — ${item.title}`,
      url: `/officer/complaint-detail.html?id=${encodeURIComponent(item.id)}`,
      group: "Complaints"
    })),
    ...actions.map(([label, url]) => ({ label, url, group: "Actions" }))
  ];
  list.replaceChildren();
  activeIndex = 0;
  if (!results.length) {
    const item = document.createElement("li");
    item.className = "palette-empty";
    item.textContent = "No results";
    list.append(item);
  } else {
    let lastGroup = "";
    results.forEach((result, index) => {
      if (result.group !== lastGroup) {
        const heading = document.createElement("li");
        heading.className = "palette-group";
        heading.setAttribute("role", "presentation");
        heading.textContent = result.group;
        list.append(heading);
        lastGroup = result.group;
      }
      const item = document.createElement("li");
      item.id = `palette-result-${index}`;
      item.className = "palette-result";
      item.setAttribute("role", "option");
      item.dataset.index = String(index);
      item.textContent = result.label;
      item.addEventListener("mousedown", (event) => {
        event.preventDefault();
        runResult(index);
      });
      list.append(item);
    });
  }
  input.setAttribute("aria-activedescendant", results.length ? `palette-result-0` : "");
  live.textContent = `${results.length} results`;
  highlightResult();
}

function highlightResult() {
  document.querySelectorAll(".palette-result").forEach((item) => {
    const selected = Number(item.dataset.index) === activeIndex;
    item.setAttribute("aria-selected", String(selected));
    item.classList.toggle("is-active", selected);
  });
  const active = document.getElementById(`palette-result-${activeIndex}`);
  active?.scrollIntoView({ block: "nearest" });
  document.getElementById("palette-search")?.setAttribute(
    "aria-activedescendant",
    active ? active.id : ""
  );
}

function runResult(index) {
  const result = results[index];
  if (!result) return;
  const searchText = document.getElementById("palette-search")?.value.trim() || "";
  closePalette();
  if (result.searchQuery) {
    window.location.assign(result.url);
  } else if (result.label === "Full search results") {
    window.location.assign(`/officer/app.html#search?q=${encodeURIComponent(searchText)}`);
  } else {
    window.location.assign(result.url);
  }
}

export function initializePalette() {
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openPalette();
    }
  });
  document.addEventListener("keydown", (event) => {
    const dialog = document.getElementById("command-palette");
    if (!dialog?.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      activeIndex = event.key === "ArrowDown"
        ? Math.min(results.length - 1, activeIndex + 1)
        : Math.max(0, activeIndex - 1);
      highlightResult();
    } else if (event.key === "Enter" && results.length) {
      event.preventDefault();
      runResult(activeIndex);
    } else if (event.key === "Tab") {
      const input = dialog.querySelector("#palette-search");
      event.preventDefault();
      input.focus();
    }
  });
  document.getElementById("palette-search")?.addEventListener("input", (event) => updateResults(event.target.value));
  document.addEventListener("input", (event) => {
    if (event.target.id === "palette-search") {
      updateResults(event.target.value);
    }
  });
}
