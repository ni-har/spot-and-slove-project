export function createPanel(title, description = "") {
  const panel = document.createElement("section");
  panel.className = "dashboard-panel";
  const heading = document.createElement("div");
  heading.className = "panel-heading";
  const content = document.createElement("div");
  const h2 = document.createElement("h2");
  h2.textContent = title;
  content.append(h2);
  if (description) {
    const p = document.createElement("p");
    p.textContent = description;
    content.append(p);
  }
  heading.append(content);
  panel.append(heading);
  return panel;
}

export function createTable(headers, rows) {
  const wrap = document.createElement("div");
  wrap.className = "queue-wrap table-scroll";
  wrap.tabIndex = 0;
  wrap.setAttribute("aria-label", `${headers.join(", ")} table`);
  const table = document.createElement("table");
  table.className = "queue-table";
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  headers.forEach((header) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = header;
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  rows.forEach((values) => {
    const tr = document.createElement("tr");
    values.forEach((value) => {
      const td = document.createElement("td");
      if (value instanceof Node) td.append(value);
      else td.textContent = String(value ?? "");
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

export function createLink(complaint) {
  const link = document.createElement("a");
  link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(complaint.id)}`;
  link.textContent = `${complaint.reference} — ${complaint.title}`;
  return link;
}

export function createEmpty(message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  return p;
}
