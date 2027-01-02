import { getNotifications, markNotificationRead } from "../store.js";
import { createPanel, createEmpty } from "./dom.js";

export function renderNotifications(container) {
  const panel = createPanel("Notifications", "Unread assignments and category escalations.");
  const notifications = getNotifications();
  if (!notifications.length) panel.append(createEmpty("You have no unread notifications."));
  notifications.forEach((notification) => {
    const row = document.createElement("article");
    row.className = "notification-row";
    const message = document.createElement("p");
    message.textContent = notification.message;
    const time = document.createElement("time");
    time.dateTime = notification.timestamp;
    time.textContent = new Date(notification.timestamp).toLocaleString();
    const read = document.createElement("button");
    read.type = "button";
    read.className = "secondary-button";
    read.textContent = "Mark as read";
    read.addEventListener("click", () => {
      try {
        markNotificationRead(notification.id);
        row.remove();
        window.dispatchEvent(new Event("notifications-changed"));
        if (!panel.querySelector(".notification-row")) {
          panel.append(createEmpty("You have no unread notifications."));
        }
      } catch (error) {
        message.textContent = error.message;
      }
    });
    row.append(message, time, read);
    if (notification.complaint_id) {
      const link = document.createElement("a");
      link.href = `/officer/complaint-detail.html?id=${encodeURIComponent(notification.complaint_id)}`;
      link.textContent = "Open complaint";
      row.append(link);
    }
    panel.append(row);
  });
  container.append(panel);
}
