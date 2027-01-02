import { getOnboardingSeen, setOnboardingSeen } from "./store.js";

const steps = [
  ["Sidebar", "Use the sidebar to move between Dashboard, Complaint status, and the work views."],
  ["Queue", "Filter the queue, open a complaint, and use actions that follow its permitted status flow."],
  ["Command palette", "Press Ctrl + K or Cmd + K to search pages and assigned-category complaints."],
  ["Settings", "Use dashboard customization and Help and shortcuts to tailor your workspace."]
];
let index = 0;
let dialog;
let previousFocus;

function finish() {
  dialog.close();
  setOnboardingSeen();
}

function showStep() {
  const [title, description] = steps[index];
  dialog.querySelector("h2").textContent = title;
  dialog.querySelector("p").textContent = description;
  dialog.querySelector("#tour-count").textContent = `Step ${index + 1} of ${steps.length}`;
  dialog.querySelector("#tour-back").disabled = index === 0;
  dialog.querySelector("#tour-next").textContent = index === steps.length - 1 ? "Finish" : "Next";
}

function createDialog() {
  dialog = document.createElement("dialog");
  dialog.id = "onboarding-dialog";
  dialog.className = "action-dialog";
  dialog.innerHTML = '<form method="dialog"><h2></h2><p></p><span id="tour-count" aria-live="polite"></span><div class="dialog-actions"><button class="secondary-button" type="button" id="tour-skip">Skip tour</button><button class="secondary-button" type="button" id="tour-back">Back</button><button class="primary-button" type="button" id="tour-next">Next</button></div></form>';
  document.body.append(dialog);
  dialog.querySelector("#tour-skip").addEventListener("click", finish);
  dialog.querySelector("#tour-back").addEventListener("click", () => {
    index = Math.max(0, index - 1);
    showStep();
  });
  dialog.querySelector("#tour-next").addEventListener("click", () => {
    if (index === steps.length - 1) finish();
    else {
      index += 1;
      showStep();
    }
  });
  dialog.addEventListener("close", () => previousFocus?.focus());
}

function openTour() {
  if (!dialog) createDialog();
  previousFocus = document.getElementById("page-title")
    || document.getElementById("dashboard-title")
    || document.activeElement;
  if (previousFocus instanceof HTMLElement && previousFocus.tabIndex < 0) {
    previousFocus.setAttribute("tabindex", "-1");
  }
  index = 0;
  showStep();
  dialog.showModal();
  dialog.querySelector("#tour-skip").focus();
}

export function initializeOnboarding() {
  if (!dialog) createDialog();
  if (!getOnboardingSeen()) window.setTimeout(openTour, 0);
  window.addEventListener("show-onboarding-tour", openTour);
}
