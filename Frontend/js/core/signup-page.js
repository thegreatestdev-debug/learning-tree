/*
FILE: js/core/signup-page.js
PART: 1
PURPOSE: Page script for pages/signup.html. Builds the navbar, sends logged-in visitors to the dashboard, validates the form (name, email, password), calls signUp() and shows readable errors. The role is never sent from here: every new account becomes 'student' through the database trigger.
DEPENDS ON: js/core/auth.js, js/core/ui.js, pages/signup.html (ids: signup-form, form-error, name, email, password, submit-btn)
USED BY: pages/signup.html
*/

import { signUp, getCurrentUser } from "./auth.js";
import { renderNavbar, showToast } from "./ui.js";

const DASHBOARD_URL = new URL("../../pages/dashboard.html", import.meta.url).href;
const LOGIN_URL = new URL("../../pages/login.html", import.meta.url).href;

const form = document.getElementById("signup-form");
const errorBox = document.getElementById("form-error");
const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");

function showError(message, field) {
  errorBox.textContent = message; // textContent: never parsed as HTML
  errorBox.hidden = false;
  [nameInput, emailInput, passwordInput].forEach((el) => el.removeAttribute("aria-invalid"));
  if (field) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
  [nameInput, emailInput, passwordInput].forEach((el) => el.removeAttribute("aria-invalid"));
}

// Returns an error message and the field to focus, or null when everything is fine.
function validate(name, email, password) {
  if (name.length < 2) return { message: "Please enter your full name.", field: nameInput };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { message: "Please enter a valid email address.", field: emailInput };
  }
  if (password.length < 6) {
    return { message: "Password is too short. Use at least 6 characters.", field: passwordInput };
  }
  return null;
}

async function onSubmit(event) {
  event.preventDefault();
  clearError();

  const name = nameInput.value.trim();
  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value; // never trimmed or logged

  const problem = validate(name, email, password);
  if (problem) {
    showError(problem.message, problem.field);
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Creating account...";

  try {
    const result = await signUp(email, password, name);
    if (result.needsConfirmation) {
      // Email confirmation is on: no session yet, so send them to log in after confirming.
      showToast("Account created. Check your email to confirm, then log in.", "success");
      setTimeout(() => window.location.replace(LOGIN_URL), 2500);
    } else {
      showToast("Welcome to Learning Tree!", "success");
      window.location.replace(DASHBOARD_URL);
    }
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = "Create account";
  }
}

async function init() {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    user = null;
  }
  if (user) {
    window.location.replace(DASHBOARD_URL); // already logged in
    return;
  }
  await renderNavbar();
  form.addEventListener("submit", onSubmit);
}

init();