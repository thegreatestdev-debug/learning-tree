/*
FILE: js/core/login-page.js
PART: 1
PURPOSE: Page script for pages/login.html. Builds the navbar, sends logged-in visitors onward, validates the form, calls signIn() and shows readable errors. After a successful login it returns the visitor to the page they were trying to open (the "next" value set by guard.js), but only if that value is a safe address on this same site; otherwise it goes to the dashboard.
DEPENDS ON: js/core/auth.js, js/core/ui.js, pages/login.html (ids: login-form, form-error, email, password, submit-btn)
USED BY: pages/login.html
*/

import { signIn, getCurrentUser } from "./auth.js";
import { renderNavbar, showToast } from "./ui.js";

const DASHBOARD_URL = new URL("../../pages/dashboard.html", import.meta.url).href;

const form = document.getElementById("login-form");
const errorBox = document.getElementById("form-error");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");

/**
 * Reads ?next= from the address bar and returns it ONLY if it is a safe path on this
 * same site. Anything else (other websites, "//host", backslashes, the login page
 * itself) returns null, so the login page can never be used to send students elsewhere.
 */
function getSafeNext() {
  const raw = new URLSearchParams(window.location.search).get("next");
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    if (url.pathname.endsWith("/pages/login.html")) return null; // avoid a redirect loop
    return url.pathname + url.search + url.hash;
  } catch (err) {
    return null;
  }
}

function destination() {
  return getSafeNext() || DASHBOARD_URL;
}

function showError(message, field) {
  errorBox.textContent = message; // textContent: never parsed as HTML
  errorBox.hidden = false;
  [emailInput, passwordInput].forEach((el) => el.removeAttribute("aria-invalid"));
  if (field) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = "";
  [emailInput, passwordInput].forEach((el) => el.removeAttribute("aria-invalid"));
}

async function onSubmit(event) {
  event.preventDefault();
  clearError();

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value; // never trimmed or logged

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showError("Please enter a valid email address.", emailInput);
    return;
  }
  if (!password) {
    showError("Please enter your password.", passwordInput);
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Logging in...";

  try {
    await signIn(email, password);
    window.location.replace(destination());
  } catch (err) {
    showError(err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = "Log in";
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
    window.location.replace(destination()); // already logged in
    return;
  }
  await renderNavbar();
  form.addEventListener("submit", onSubmit);
}

init();