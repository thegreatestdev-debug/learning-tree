/*
FILE: js/core/ui.js
PART: 1
PURPOSE: Shared interface helpers. renderNavbar() builds the top navigation (links depend on login state and role, plus a Log out button). showToast(message, type) shows a short message. openModal(id) and closeModal(id) show and hide a .modal element. All text goes in with textContent, so user-generated text is never parsed as HTML.
DEPENDS ON: js/core/auth.js, css/components.css (for .navbar, .btn, .modal, .toast)
USED BY: js/core/login-page.js, js/core/signup-page.js, js/core/dashboard-page.js, and every page script in Part 2 and Part 3 (each calls renderNavbar(); quiz and library scripts also use showToast and the modal helpers)
*/

import { getCurrentUser, getRole, signOut } from "./auth.js";

// Built from this file's own location, so links work from any page depth.
const ROOT_URL = new URL("../../", import.meta.url);
const PAGES_URL = new URL("../../pages/", import.meta.url);

function pageUrl(name) {
  return new URL(name, PAGES_URL).href;
}

// Builds <li><a href="...">label</a></li>. Uses textContent, never innerHTML.
function makeLink(label, href) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.href = href;
  a.textContent = label;
  if (new URL(href, window.location.href).pathname === window.location.pathname) {
    a.setAttribute("aria-current", "page");
  }
  li.appendChild(a);
  return li;
}

/**
 * Builds the navbar at the top of the page. Call it on every page: await renderNavbar();
 * Logged out: Log in + Sign up. Logged in: Dashboard, Courses, Log out.
 * Lecturers and admins also get Upload material and Quiz builder.
 */
export async function renderNavbar() {
  let user = null;
  let role = null;
  try {
    user = await getCurrentUser();
    if (user) role = await getRole();
  } catch (err) {
    user = null;
  }

  let navbar = document.querySelector("header.navbar");
  if (!navbar) {
    navbar = document.createElement("header");
    navbar.className = "navbar";
    document.body.prepend(navbar);
  }
  navbar.replaceChildren();

  const inner = document.createElement("div");
  inner.className = "container navbar-inner";

  const brand = document.createElement("a");
  brand.className = "navbar-brand";
  brand.textContent = "Learning Tree";
  brand.href = user ? pageUrl("dashboard.html") : new URL("index.html", ROOT_URL).href;

  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Main");
  const list = document.createElement("ul");
  list.className = "navbar-links";

  if (user) {
    list.appendChild(makeLink("Dashboard", pageUrl("dashboard.html")));
    list.appendChild(makeLink("Courses", pageUrl("courses.html")));
    if (role === "lecturer" || role === "admin") {
      list.appendChild(makeLink("Upload material", pageUrl("upload-material.html")));
      list.appendChild(makeLink("Quiz builder", pageUrl("quiz-builder.html")));
    }

    const li = document.createElement("li");
    const logout = document.createElement("button");
    logout.type = "button";
    logout.className = "btn btn-secondary";
    logout.textContent = "Log out";
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      try {
        await signOut();
        window.location.replace(pageUrl("login.html"));
      } catch (err) {
        logout.disabled = false;
        showToast(err.message, "error");
      }
    });
    li.appendChild(logout);
    list.appendChild(li);
  } else {
    list.appendChild(makeLink("Log in", pageUrl("login.html")));
    list.appendChild(makeLink("Sign up", pageUrl("signup.html")));
  }

  nav.appendChild(list);
  inner.appendChild(brand);
  inner.appendChild(nav);
  navbar.appendChild(inner);
}

// ---------- Toast ----------
let toastTimer = null;

/**
 * Shows a short message at the bottom of the screen for 4 seconds.
 * type: "success" | "error" | "warning" | "info" (anything else becomes "info").
 */
export function showToast(message, type = "info") {
  const kinds = ["success", "error", "warning", "info"];
  const kind = kinds.includes(type) ? type : "info";

  const old = document.querySelector(".toast");
  if (old) old.remove();
  clearTimeout(toastTimer);

  const toast = document.createElement("div");
  toast.className = "toast toast-" + kind;
  toast.setAttribute("role", kind === "error" ? "alert" : "status");
  toast.textContent = String(message); // safe: never parsed as HTML
  document.body.appendChild(toast);

  toastTimer = setTimeout(() => toast.remove(), 4000);
}

// ---------- Modal ----------
// A modal is <div class="modal" id="..." hidden><div class="modal-content">...</div></div>
const lastFocused = new Map();

function onEscape(event) {
  if (event.key !== "Escape") return;
  const open = document.querySelectorAll(".modal:not([hidden])");
  if (open.length) closeModal(open[open.length - 1].id);
}

/** Shows the modal with this id. Esc or a click on the dark backdrop closes it. */
export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;

  if (!el.dataset.modalReady) {
    el.dataset.modalReady = "1";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.addEventListener("click", (event) => {
      if (event.target === el) closeModal(id);
    });
  }

  lastFocused.set(id, document.activeElement);
  el.hidden = false;
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onEscape);

  const first = el.querySelector("input, select, textarea, button, [href]");
  if (first) first.focus();
}

/** Hides the modal with this id and returns focus to where it was. */
export function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;

  el.hidden = true;
  const previous = lastFocused.get(id);
  lastFocused.delete(id);
  if (previous && previous.focus) previous.focus();

  if (!document.querySelector(".modal:not([hidden])")) {
    document.body.style.overflow = "";
    document.removeEventListener("keydown", onEscape);
  }
}
