import { dismissAnnouncement, getAnnouncements } from "./store.js";

function renderAnnouncements() {
  const heading = document.querySelector(".page-heading");
  if (!heading) return;
  document.getElementById("announcement-banner")?.remove();
  const announcements = getAnnouncements();
  if (!announcements.length) return;
  const banner = document.createElement("section");
  banner.id = "announcement-banner";
  banner.className = "announcement-banner";
  banner.setAttribute("aria-label", "Announcement");
  const message = document.createElement("p");
  message.textContent = announcements[0].message;
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "secondary-button";
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => {
    try {
      dismissAnnouncement(announcements[0].id);
      renderAnnouncements();
    } catch (error) {
      banner.textContent = error.message;
    }
  });
  banner.append(message, dismiss);
  heading.after(banner);
}

renderAnnouncements();
