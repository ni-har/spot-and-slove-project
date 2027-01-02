import { initializeStore, loginOfficer, resetDemoData } from "./store.js";

const form = document.getElementById("login-form");
const errorMessage = document.getElementById("login-error");
const resetButton = document.getElementById("reset-demo-data");

try {
  initializeStore();
} catch {
  errorMessage.textContent = "Demo data could not be loaded. Use Reset demo data to restore it.";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  errorMessage.textContent = "";

  const formData = new FormData(form);
  try {
    const result = loginOfficer(formData.get("email"), formData.get("password"));
    if (!result.ok) {
      errorMessage.textContent = result.error;
      return;
    }
    window.location.assign("/officer/dashboard.html");
  } catch {
    errorMessage.textContent = "Sign in could not be completed. Reset the demo data and try again.";
  }
});

resetButton.addEventListener("click", () => {
  try {
    resetDemoData();
    errorMessage.textContent = "Demo data has been reset.";
  } catch {
    errorMessage.textContent = "Demo data could not be reset in this browser.";
  }
});
