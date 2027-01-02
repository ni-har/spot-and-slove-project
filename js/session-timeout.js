import { logoutOfficer } from "./store.js";

const warningAt = 14 * 60 * 1000;
const timeoutAt = 15 * 60 * 1000;
let lastActivity = Date.now();
let warned = false;
let dialog;

function createDialog() {
  dialog = document.createElement("dialog");
  dialog.id = "session-timeout-dialog";
  dialog.className = "action-dialog";
  dialog.setAttribute("aria-labelledby", "session-timeout-title");
  dialog.innerHTML = '<form method="dialog"><h2 id="session-timeout-title">Session expiring</h2><p>Your demo session will end in one minute due to inactivity.</p><div class="dialog-actions"><button class="secondary-button" id="timeout-logout" type="button">Log out</button><button class="primary-button" id="timeout-stay" type="submit">Stay signed in</button></div></form>';
  document.body.append(dialog);
  dialog.querySelector("#timeout-stay").addEventListener("click", resetActivity);
  dialog.querySelector("#timeout-logout").addEventListener("click", logout);
  dialog.addEventListener("close", () => {
    if (Date.now() - lastActivity < warningAt) resetActivity();
  });
}

function resetActivity() {
  lastActivity = Date.now();
  warned = false;
}

function logout() {
  logoutOfficer();
  window.location.assign("/officer-test-login.html");
}

export function initializeSessionTimeout() {
  if (!dialog) createDialog();
  ["pointerdown", "keydown", "input", "touchstart"].forEach((type) => {
    document.addEventListener(type, resetActivity, { passive: true });
  });
  window.setInterval(() => {
    const idle = Date.now() - lastActivity;
    if (idle >= timeoutAt) {
      logout();
    } else if (idle >= warningAt && !warned) {
      warned = true;
      dialog.showModal();
      dialog.querySelector("#timeout-stay").focus();
    }
  }, 1000);
}
