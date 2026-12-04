/*
FILE: js/core/dashboard-page.js
PART: 1
PURPOSE: Page script for pages/dashboard.html. Protects the page with requireLogin(), builds the navbar, greets the user by name, lists enrolled courses and the most recent quiz scores, shows the lecturer quick links for lecturers and admins, and shows a "no access" message when a student was sent here from a lecturer page (?denied=1).
DEPENDS ON: js/core/supabase.js, js/core/auth.js, js/core/guard.js, js/core/ui.js, pages/dashboard.html (ids: welcome-title, courses-loading, courses-list, courses-empty, scores-loading, scores-list, scores-empty, staff-links)
USED BY: pages/dashboard.html
*/

import { supabase } from "./supabase.js";
import { getRole } from "./auth.js";
import { requireLogin } from "./guard.js";
import { renderNavbar, showToast } from "./ui.js";

// The first thing every protected page does: redirect to login if not logged in.
const user = await requireLogin();
await renderNavbar();

const COURSE_PAGE = "course.html?id=";        // Part 2 page, per the URL contract
const RESULTS_PAGE = "results.html?attempt="; // Part 3 page, per the URL contract

const $ = (id) => document.getElementById(id);

// Supabase may return a joined row as an object or as a one-item array.
function one(value) {
  return Array.isArray(value) ? value[0] || null : value || null;
}

function makeItem(label, href, metaText) {
  const li = document.createElement("li");
  li.className = "dash-item";

  const a = document.createElement("a");
  a.href = href;
  a.textContent = label; // textContent: never parsed as HTML
  li.appendChild(a);

  if (metaText) {
    const meta = document.createElement("span");
    meta.className = "dash-meta";
    meta.textContent = metaText;
    li.appendChild(meta);
  }
  return li;
}

function fillList(listId, loadingId, emptyId, items) {
  $(loadingId).hidden = true;
  if (items.length === 0) {
    $(emptyId).hidden = false;
    return;
  }
  const list = $(listId);
  list.replaceChildren(...items);
  list.hidden = false;
}

function showLoadError(listLoadingId, text) {
  const el = $(listLoadingId);
  el.textContent = text;
  el.hidden = false;
}

async function loadWelcome() {
  let name = "";
  try {
    const { data } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
    name = data && data.name ? data.name.trim() : "";
  } catch (err) {
    name = "";
  }
  $("welcome-title").textContent = name ? "Welcome, " + name : "Welcome";
}

async function loadCourses() {
  const { data, error } = await supabase
    .from("enrollments")
    .select("id, course_id, courses(id, title, code)")
    .eq("user_id", user.id);
  if (error) throw error;

  const items = [];
  for (const row of data || []) {
    const course = one(row.courses);
    if (!course) continue;
    const label = course.code ? course.code + ": " + course.title : course.title;
    items.push(makeItem(label, COURSE_PAGE + encodeURIComponent(course.id)));
  }
  fillList("courses-list", "courses-loading", "courses-empty", items);
}

async function loadScores() {
  const { data, error } = await supabase
    .from("attempts")
    .select("id, score, taken_at, quizzes(title)")
    .eq("user_id", user.id)
    .order("taken_at", { ascending: false })
    .limit(5);
  if (error) throw error;

  const items = [];
  for (const row of data || []) {
    const quiz = one(row.quizzes);
    const title = quiz && quiz.title ? quiz.title : "Quiz";
    const when = row.taken_at ? new Date(row.taken_at).toLocaleDateString() : "";
    const meta = "Score: " + row.score + (when ? " | " + when : "");
    items.push(makeItem(title, RESULTS_PAGE + encodeURIComponent(row.id), meta));
  }
  fillList("scores-list", "scores-loading", "scores-empty", items);
}

async function showStaffLinks() {
  const role = await getRole();
  if (role === "lecturer" || role === "admin") $("staff-links").hidden = false;
}

// A student was sent here by requireRole() (see guard.js).
const params = new URLSearchParams(window.location.search);
if (params.get("denied") === "1") {
  showToast("You do not have access to that page.", "error");
  params.delete("denied");
  const query = params.toString();
  history.replaceState(null, "", window.location.pathname + (query ? "?" + query : ""));
}

// Each section loads on its own, so one failure never blanks the whole page.
const results = await Promise.allSettled([loadWelcome(), loadCourses(), loadScores(), showStaffLinks()]);

if (results[1].status === "rejected") {
  showLoadError("courses-loading", "Could not load your courses. Check your connection and refresh.");
}
if (results[2].status === "rejected") {
  showLoadError("scores-loading", "Could not load your scores. Check your connection and refresh.");
}
if (results[1].status === "rejected" || results[2].status === "rejected") {
  showToast("Some information could not be loaded.", "error");
}