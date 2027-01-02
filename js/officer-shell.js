import { getCategories, getNotifications, logoutOfficer, requireOfficer } from "./store.js";
import { initializePalette } from "./palette.js";
import { initializeShortcuts } from "./shortcuts.js";
import { initializeSessionTimeout } from "./session-timeout.js";
import { initializeOnboarding } from "./onboarding.js";

function initializeShell() {
  const officer = requireOfficer();
  if (!officer) {
    return;
  }

  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const openButton = document.getElementById("sidebar-open");
  const closeButton = document.getElementById("sidebar-close");
  const logoutButton = document.getElementById("logout-button");
  let previousUnreadCount = null;

  const profileName = document.getElementById("profile-name");
  const profileCategories = document.getElementById("profile-categories");
  if (profileName) profileName.textContent = officer.displayName;
  if (profileCategories) {
    profileCategories.textContent = getCategories()
      .filter((category) => officer.assignedCategoryIds.includes(category.id))
      .map((category) => category.name)
      .join(", ");
  }

  let liveRegion = document.getElementById("global-live-region");
  if (!liveRegion) {
    liveRegion = document.createElement("div");
    liveRegion.id = "global-live-region";
    liveRegion.className = "sr-only";
    liveRegion.setAttribute("aria-live", "polite");
    document.body.append(liveRegion);
  }
  const notificationCount = document.getElementById("notification-count");
  const notificationButton = document.getElementById("notification-button");
  function updateNotificationCount() {
    const unread = getNotifications().length;
    if (notificationCount) {
      notificationCount.textContent = String(unread);
      notificationCount.hidden = unread === 0;
      notificationCount.setAttribute("aria-live", "polite");
    }
    if (notificationButton) notificationButton.setAttribute("aria-label", `Notifications, ${unread} unread`);
    if (previousUnreadCount !== null && previousUnreadCount !== unread) {
      liveRegion.textContent = `${unread} unread notifications`;
    }
    previousUnreadCount = unread;
  }
  updateNotificationCount();
  window.addEventListener("complaint-data-refresh", updateNotificationCount);
  window.addEventListener("notifications-changed", updateNotificationCount);

  const navigation = document.querySelector(".sidebar-nav");
  if (navigation && !document.getElementById("app-view") && !document.querySelector(".addon-nav-link")) {
    const links = [
      ["Complaint board", "complaints"],
      ["Work orders", "work-orders"], ["Recurring issues", "recurring"],
      ["Delay reasons", "delays"],
      ["Today's plan", "today"], ["Shift handover", "handover"],
      ["Notifications", "notifications"], ["Reports centre", "reports"],
      ["Weekly summary", "weekly"], ["SLA compliance", "sla"],
      ["Busiest days", "busiest"], ["Help and shortcuts", "help"],
      ["Search results", "search"]
    ];
    links.forEach(([label, route]) => {
      const link = document.createElement("a");
      link.className = "nav-link addon-nav-link";
      link.href = `/officer/app.html#${route}`;
      link.textContent = label;
      navigation.append(link);
    });
  }

  if (!document.querySelector(".skip-link")) {
    const skip = document.createElement("a");
    skip.className = "skip-link";
    skip.href = "#main-content";
    skip.textContent = "Skip to content";
    document.body.prepend(skip);
  }
  document.querySelector("main")?.setAttribute("id", "main-content");
  const pageHeading = document.querySelector(".page-heading");
  if (pageHeading && !document.querySelector(".breadcrumbs")) {
    const breadcrumbs = document.createElement("nav");
    breadcrumbs.className = "breadcrumbs";
    breadcrumbs.setAttribute("aria-label", "Breadcrumb");
    const home = document.createElement("a");
    home.href = "/officer/dashboard.html";
    home.textContent = "Dashboard";
    const separator = document.createElement("span");
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = " / ";
    const current = document.createElement("span");
    current.textContent = pageHeading.querySelector("h1")?.textContent || "Officer workspace";
    breadcrumbs.append(home, separator, current);
    pageHeading.before(breadcrumbs);
  }
  if (pageHeading && !pageHeading.querySelector(".last-updated")) {
    const updated = document.createElement("span");
    updated.className = "demo-note last-updated";
    updated.textContent = `Last updated ${new Date().toLocaleTimeString()}`;
    pageHeading.append(updated);
  }
  if (!document.querySelector(".demo-footer")) {
    const footer = document.createElement("footer");
    footer.className = "demo-footer";
    footer.textContent = "Demo data · Front-end only. No network connection required.";
    document.querySelector("main")?.append(footer);
  }

  function setSidebarOpen(isOpen) {
    sidebar.classList.toggle("is-open", isOpen);
    backdrop.classList.toggle("is-visible", isOpen);
    openButton.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
      closeButton.focus();
    } else {
      openButton.focus();
    }
  }

  openButton.addEventListener("click", () => setSidebarOpen(true));
  closeButton.addEventListener("click", () => setSidebarOpen(false));
  backdrop.addEventListener("click", () => setSidebarOpen(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebar.classList.contains("is-open")) {
      setSidebarOpen(false);
    }
  });

  document.querySelectorAll(".sidebar a").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.matchMedia("(max-width: 767px)").matches) {
        setSidebarOpen(false);
      }
    });
  });

  logoutButton.addEventListener("click", () => {
    logoutOfficer();
    window.location.assign("/officer-test-login.html");
  });

  notificationButton?.addEventListener("click", () => {
    window.location.assign("/officer/app.html#notifications");
  });

  initializePalette();
  initializeShortcuts();
  initializeSessionTimeout();
  initializeOnboarding();
}

initializeShell();
