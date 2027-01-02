import { getComplaint, undoStatusChange } from "./store.js";

const toast = document.getElementById("undo-toast");
const activeTimers = new Map();

window.addEventListener("status-change-recorded", (event) => {
  if (!toast) return;
  const { complaintId, eventId } = event.detail;
  const complaint = getComplaint(complaintId);
  const item = document.createElement("div");
  item.className = "undo-toast-item";
  const text = document.createElement("span");
  text.textContent = `Status updated for ${complaint?.reference || "complaint"}.`;
  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "small-button";
  undo.textContent = "Undo";
  undo.addEventListener("click", () => {
    try {
      undoStatusChange(complaintId, eventId);
      window.clearTimeout(activeTimers.get(eventId));
      activeTimers.delete(eventId);
      item.remove();
      toast.hidden = toast.childElementCount === 0;
      window.dispatchEvent(new Event("complaint-data-refresh"));
    } catch (error) {
      text.textContent = error.message;
      undo.remove();
    }
  });
  item.append(text, undo);
  toast.append(item);
  toast.hidden = false;
  activeTimers.set(eventId, window.setTimeout(() => {
    item.remove();
    activeTimers.delete(eventId);
    toast.hidden = toast.childElementCount === 0;
  }, 6000));
});
