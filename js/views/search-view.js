import { getComplaints, getSearchPageResults } from "../store.js";
import { createEmpty, createPanel, createTable } from "./dom.js";

const pages = [
  ["Dashboard", "dashboard"],
  ["Complaint status", "complaints"],
  ["Report analysis", "analysis"],
  ["Today's plan", "today"],
  ["Shift handover", "handover"],
  ["Notifications", "notifications"],
  ["Help and shortcuts", "help"],
  ["Reports centre", "reports"],
  ["Weekly summary", "weekly"],
  ["SLA compliance", "sla"],
  ["Busiest days", "busiest"],
  ["Search results", "search"],
  ["Work orders", "work-orders"],
  ["Recurring issues", "recurring"],
  ["Delay reasons", "delays"]
];

const statuses = [
  "Submitted", "Under review", "Assigned", "In progress", "Needs information",
  "Resolved", "Closed", "Rejected", "Duplicate", "Reopened"
];

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function appendHighlighted(parent, value, query) {
  const text = String(value ?? "");
  const terms = query.trim().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    parent.append(document.createTextNode(text));
    return;
  }
  const expression = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "ig");
  text.split(expression).forEach((part) => {
    if (terms.some((term) => part.toLowerCase() === term.toLowerCase())) {
      const match = document.createElement("strong");
      const underline = document.createElement("u");
      underline.textContent = part;
      match.append(underline);
      parent.append(match);
    } else {
      parent.append(document.createTextNode(part));
    }
  });
}

function readHashFilters() {
  const params = new URLSearchParams(window.location.hash.split("?")[1] || "");
  return {
    query: params.get("q") || "",
    status: params.get("status") || "",
    categoryId: params.get("category") || "",
    priority: params.get("priority") || "",
    dateRange: params.get("date") || "all",
    assignedToMe: params.get("mine") === "true",
    sort: params.get("sort") || "newest"
  };
}

function writeHashFilters(filters, replace = false) {
  const params = new URLSearchParams();
  params.set("q", filters.query);
  if (filters.status) params.set("status", filters.status);
  if (filters.categoryId) params.set("category", filters.categoryId);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.dateRange !== "all") params.set("date", filters.dateRange);
  if (filters.assignedToMe) params.set("mine", "true");
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  const hash = `#search?${params.toString()}`;
  if (replace) window.history.replaceState(null, "", hash);
  else window.location.hash = hash.slice(1);
}

function addSelectOption(select, value, label) {
  select.add(new Option(label, value));
}

function createComplaintGroup(group, query, onShowMore) {
  const details = document.createElement("details");
  details.className = "dashboard-panel";
  details.open = true;
  const heading = document.createElement("summary");
  heading.className = "panel-heading";
  const category = document.createElement("span");
  category.textContent = group.category;
  const count = document.createElement("span");
  count.textContent = `${group.total} ${group.total === 1 ? "complaint" : "complaints"}`;
  heading.append(category, count);

  const list = document.createElement("ul");
  group.complaints.forEach((complaint) => {
    const item = document.createElement("li");
    const reference = document.createElement("a");
    reference.href = `/officer/complaint-detail.html?id=${encodeURIComponent(complaint.id)}`;
    appendHighlighted(reference, complaint.reference, query);
    const title = document.createElement("p");
    appendHighlighted(title, complaint.title, query);
    const meta = document.createElement("p");
    const age = `${complaint.ageDays} ${complaint.ageDays === 1 ? "day" : "days"}`;
    meta.textContent = `Status: ${complaint.status} | Priority: ${complaint.priority} | Age: ${age} | ${complaint.slaText} | Assigned officer: ${complaint.assignedOfficer || "Unassigned"}`;
    item.append(reference, title, meta);
    list.append(item);
  });
  details.append(heading, list);
  if (group.complaints.length < group.total) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "secondary-button";
    more.textContent = "Show more";
    more.setAttribute("aria-label", `Show more complaints in ${group.category}`);
    more.addEventListener("click", () => onShowMore(group.categoryId));
    details.append(more);
  }
  return details;
}

export function renderSearch(container) {
  const initial = readHashFilters();
  const panel = createPanel(
    "Search results",
    "Search complaints, officer notes, public updates, and pages in your assigned categories."
  );
  const form = document.createElement("form");
  form.className = "queue-controls";
  const filtersGrid = document.createElement("div");
  filtersGrid.className = "filter-grid";
  const queryField = document.createElement("div");
  queryField.className = "field";
  const queryLabel = document.createElement("label");
  queryLabel.htmlFor = "search-results-query";
  queryLabel.textContent = "Search";
  const queryInput = document.createElement("input");
  queryInput.id = queryLabel.htmlFor;
  queryInput.className = "form-control";
  queryInput.type = "search";
  queryInput.autocomplete = "off";
  queryInput.value = initial.query;
  queryField.append(queryLabel, queryInput);

  const status = document.createElement("select");
  addSelectOption(status, "", "All statuses");
  statuses.forEach((value) => addSelectOption(status, value, value));
  status.value = initial.status;

  const category = document.createElement("select");
  addSelectOption(category, "", "All assigned categories");
  [...new Map(getComplaints().map((item) => [item.categoryId, item.category])).entries()]
    .sort((left, right) => left[1].localeCompare(right[1]))
    .forEach(([id, label]) => addSelectOption(category, id, label));
  category.value = initial.categoryId;

  const priority = document.createElement("select");
  [
    ["", "All priorities"],
    ["low", "Low"],
    ["normal", "Normal"],
    ["high", "High"]
  ].forEach(([value, label]) => addSelectOption(priority, value, label));
  priority.value = initial.priority;

  const dateRange = document.createElement("select");
  [
    ["all", "All time"],
    ["7d", "Last 7 days"],
    ["30d", "Last 30 days"],
    ["90d", "Last 90 days"]
  ].forEach(([value, label]) => addSelectOption(dateRange, value, label));
  dateRange.value = initial.dateRange;

  const sort = document.createElement("select");
  [
    ["newest", "Newest"],
    ["oldest", "Oldest"],
    ["priority", "Priority"],
    ["mostOverdue", "Most overdue"]
  ].forEach(([value, label]) => addSelectOption(sort, value, label));
  sort.value = initial.sort;

  const makeField = (labelText, id, control) => {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = labelText;
    control.id = id;
    control.className = "form-control";
    field.append(label, control);
    return field;
  };
  const assignedField = document.createElement("div");
  assignedField.className = "field";
  const assignedLabel = document.createElement("label");
  const assignedToMe = document.createElement("input");
  assignedToMe.type = "checkbox";
  assignedToMe.checked = initial.assignedToMe;
  assignedToMe.id = "search-assigned-to-me";
  assignedLabel.htmlFor = assignedToMe.id;
  assignedLabel.append(assignedToMe, document.createTextNode(" Assigned to me"));
  assignedField.append(assignedLabel);

  const searchButton = document.createElement("button");
  searchButton.type = "submit";
  searchButton.className = "primary-button";
  searchButton.textContent = "Search";
  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.className = "secondary-button";
  clearButton.textContent = "Clear filters";
  filtersGrid.append(
    queryField,
    makeField("Status", "search-status", status),
    makeField("Category", "search-category", category),
    makeField("Priority", "search-priority", priority),
    makeField("Date range", "search-date-range", dateRange),
    makeField("Sort by", "search-sort", sort),
    assignedField
  );
  const actions = document.createElement("div");
  actions.className = "filter-footer";
  actions.append(
    searchButton,
    clearButton
  );
  form.append(filtersGrid, actions);

  const summary = document.createElement("p");
  summary.setAttribute("role", "status");
  summary.setAttribute("aria-live", "polite");
  summary.setAttribute("aria-atomic", "true");
  const tabList = document.createElement("div");
  tabList.className = "tab-list";
  tabList.setAttribute("role", "tablist");
  tabList.setAttribute("aria-label", "Search result types");
  const tabPanel = document.createElement("div");
  tabPanel.setAttribute("role", "tabpanel");
  tabPanel.tabIndex = 0;
  const output = document.createElement("div");
  panel.append(form, summary, tabList, tabPanel);
  container.append(panel);

  let filters = initial;
  let activeTab = ["complaints", "notes", "pages"].includes(new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab"))
    ? new URLSearchParams(window.location.hash.split("?")[1] || "").get("tab")
    : "complaints";
  let pageSizes = {};
  let currentResults = null;
  const tabs = [
    ["complaints", "Complaints"],
    ["notes", "Notes"],
    ["pages", "Pages"]
  ];

  function updateUrl(replace) {
    writeHashFilters(filters, replace);
  }

  function renderTabButtons() {
    tabList.replaceChildren();
    tabs.forEach(([key, label]) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "tab-button";
      tab.id = `search-tab-${key}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "search-tab-panel");
      tab.setAttribute("aria-selected", String(activeTab === key));
      tab.tabIndex = activeTab === key ? 0 : -1;
      tab.textContent = label;
      tab.addEventListener("click", () => {
        activeTab = key;
        renderTabButtons();
        renderOutput();
      });
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const currentIndex = tabs.findIndex(([value]) => value === activeTab);
        const nextIndex = event.key === "Home" ? 0
          : event.key === "End" ? tabs.length - 1
            : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        activeTab = tabs[nextIndex][0];
        renderTabButtons();
        renderOutput();
        document.getElementById(`search-tab-${activeTab}`).focus();
      });
      tabList.append(tab);
    });
    tabPanel.id = "search-tab-panel";
    tabPanel.setAttribute("aria-labelledby", `search-tab-${activeTab}`);
  }

  function readControls() {
    filters = {
      query: queryInput.value.trim(),
      status: status.value,
      categoryId: category.value,
      priority: priority.value,
      dateRange: dateRange.value,
      assignedToMe: assignedToMe.checked,
      sort: sort.value
    };
  }

  function renderOutput() {
    readControls();
    currentResults = getSearchPageResults({ ...filters, limit: 10, limitsByCategory: pageSizes });
    summary.textContent = `${currentResults.totalComplaintCount} ${currentResults.totalComplaintCount === 1 ? "complaint" : "complaints"} in ${currentResults.categoryCount} ${currentResults.categoryCount === 1 ? "category" : "categories"}`;
    output.replaceChildren();
    if (activeTab === "complaints") {
      if (!currentResults.complaintGroups.length) {
        output.append(createEmpty("No complaints match your search."));
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "secondary-button";
        clear.textContent = "Clear filters";
        clear.addEventListener("click", clearAll);
        output.append(clear);
      } else {
        currentResults.complaintGroups.forEach((group) => output.append(
          createComplaintGroup(group, filters.query, (categoryId) => {
            pageSizes[categoryId] = (pageSizes[categoryId] || 10) + 10;
            renderOutput();
          })
        ));
      }
    } else if (activeTab === "notes") {
      if (!filters.query) {
        output.append(createEmpty("Enter a search term to find complaint notes and updates."));
      } else if (!currentResults.notes.length) {
        output.append(createEmpty("No notes match your search."));
      } else {
        output.append(createTable(
          ["Reference", "Complaint", "Category", "Type", "Note", "Recorded"],
          currentResults.notes.map((note) => {
            const link = document.createElement("a");
            link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(note.complaintId)}`;
            appendHighlighted(link, note.reference, filters.query);
            const complaintTitle = document.createElement("span");
            appendHighlighted(complaintTitle, note.title, filters.query);
            const noteText = document.createElement("span");
            appendHighlighted(noteText, note.text, filters.query);
            return [
              link,
              complaintTitle,
              note.category,
              note.visibility,
              noteText,
              new Date(note.timestamp).toLocaleString()
            ];
          })
        ));
      }
    } else {
      const pageTerms = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
      const matchingPages = pages.filter(([label]) => (
        pageTerms.every((term) => label.toLowerCase().includes(term))
      ));
      if (!matchingPages.length) {
        output.append(createEmpty("No pages match your search."));
      } else {
        const list = document.createElement("ul");
        matchingPages.forEach(([label, route]) => {
          const item = document.createElement("li");
          const link = document.createElement("a");
          link.href = `#${route}`;
          appendHighlighted(link, label, filters.query);
          item.append(link);
          list.append(item);
        });
        output.append(list);
      }
    }
    tabPanel.replaceChildren(output);
  }

  function clearAll() {
    queryInput.value = "";
    status.value = "";
    category.value = "";
    priority.value = "";
    dateRange.value = "all";
    assignedToMe.checked = false;
    sort.value = "newest";
    pageSizes = {};
    readControls();
    updateUrl(true);
    renderOutput();
    queryInput.focus();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    readControls();
    pageSizes = {};
    writeHashFilters(filters);
  });
  [status, category, priority, dateRange, sort, assignedToMe].forEach((control) => {
    control.addEventListener("change", () => {
      readControls();
      pageSizes = {};
      updateUrl(true);
      renderOutput();
    });
  });
  clearButton.addEventListener("click", clearAll);

  const globalSearch = document.getElementById("global-search-input");
  if (globalSearch) globalSearch.value = initial.query;
  renderTabButtons();
  renderOutput();
}
