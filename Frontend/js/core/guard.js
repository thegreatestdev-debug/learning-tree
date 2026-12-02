/*
FILE: js/core/guard.js
PART: 1
PURPOSE: Page protection. requireLogin() sends visitors who are not logged in to the login page. requireRole(role) also blocks users whose role is too low (a student cannot open lecturer pages). The page stays hidden until the check passes, so protected content never flashes on screen.
DEPENDS ON: js/core/auth.js
USED BY: js/core/dashboard-page.js, and every protected page script in Part 2 and Part 3 (they call requireLogin() first, lecturer/admin pages also call requireRole())
*/

import { getCurrentUser, getRole } from "./auth.js";

// Built from this file's own location, so the links work from any page.
const LOGIN_URL = new URL("../../pages/login.html", import.meta.url);
const DASHBOARD_URL = new URL("../../pages/dashboard.html", import.meta.url);

// Higher number = more access. requireRole("lecturer") lets lecturers AND admins in.
const ROLE_LEVEL = { student: 1, lecturer: 2, admin: 3 };

function hidePage() {
  document.documentElement.hidden = true; // base.css makes [hidden] always win
}

function showPage() {
  document.documentElement.hidden = false;
}

// Redirects, then never resolves, so the rest of the page script does not run.
function goTo(url) {
  window.location.replace(url.href);
  return new Promise(() => {});
}

function goToLogin() {
  const url = new URL(LOGIN_URL);
  url.searchParams.set("next", window.location.pathname + window.location.search);
  return goTo(url);
}

/**
 * Call at the start of every protected page: await requireLogin();
 * Returns the logged-in user, or redirects to the login page.
 */
export async function requireLogin() {
  hidePage();
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    user = null;
  }
  if (!user) return goToLogin();
  showPage();
  return user;
}

/**
 * Call on lecturer/admin pages: await requireRole("lecturer");
 * Not logged in -> login page. Logged in but role too low -> dashboard (?denied=1).
 * Returns the user when allowed.
 */
export async function requireRole(role) {
  hidePage();
  const needed = ROLE_LEVEL[role];
  if (!needed) {
    throw new Error('requireRole: unknown role "' + role + '". Use student, lecturer or admin.');
  }

  let user = null;
  let current = null;
  try {
    user = await getCurrentUser();
    if (user) current = await getRole();
  } catch (err) {
    user = null;
  }

  if (!user) return goToLogin();

  if (!current || (ROLE_LEVEL[current] || 0) < needed) {
    const url = new URL(DASHBOARD_URL);
    url.searchParams.set("denied", "1");
    return goTo(url);
  }

  showPage();
  return user;
}