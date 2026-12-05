/*
FILE: js/library/courses.js
PART: 2
PURPOSE: Page script for the course list. Guards the page, fetches all courses from Supabase, and renders a searchable, escaped course grid linking to course.html?id=<course_id>.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/ui.js
USED BY: pages/courses.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin } from "../core/guard.js";
import { renderNavbar, showToast } from "../core/ui.js";

const state = {
  courses: [],
  query: "",
};

const els = {
  form: document.getElementById("lib-search-form"),
  input: document.getElementById("lib-search-input"),
  clear: document.getElementById("lib-search-clear"),
  status: document.getElementById("lib-status"),
  grid: document.getElementById("lib-course-grid"),
  empty: document.getElementById("lib-empty"),
};

function setStatus(message) {
  if (!els.status) return;
  if (!message) {
    els.status.hidden = true;
    els.status.textContent = "";
    return;
  }
  els.status.hidden = false;
  els.status.textContent = message;
}

function matchesQuery(course, query) {
  if (!query) return true;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const title = (course.title || "").toLowerCase();
  const code = (course.code || "").toLowerCase();
  return title.includes(needle) || code.includes(needle);
}

function buildCourseCard(course) {
  const card = document.createElement("a");
  card.className = "lib-course-card";
  card.href = `course.html?id=${encodeURIComponent(course.id)}`;

  if (course.code) {
    const code = document.createElement("span");
    code.className = "lib-course-code";
    code.textContent = course.code;
    card.appendChild(code);
  }

  const title = document.createElement("h2");
  title.className = "lib-course-title";
  title.textContent = course.title || "Untitled course";
  card.appendChild(title);

  if (course.description) {
    const desc = document.createElement("p");
    desc.className = "lib-course-desc";
    desc.textContent = course.description;
    card.appendChild(desc);
  }

  return card;
}

function renderCourses() {
  if (!els.grid) return;

  const visible = state.courses.filter((course) => matchesQuery(course, state.query));

  els.grid.replaceChildren();
  els.grid.hidden = visible.length === 0;
  if (els.empty) els.empty.hidden = visible.length !== 0;

  for (const course of visible) {
    els.grid.appendChild(buildCourseCard(course));
  }
}

async function loadCourses() {
  setStatus("Loading courses…");

  const { data, error } = await supabase
    .from("courses")
    .select("id, title, code, description")
    .order("title", { ascending: true });

  if (error) {
    setStatus("");
    if (els.empty) els.empty.hidden = true;
    showToast("Could not load courses. Please try again.", "error");
    return;
  }

  state.courses = Array.isArray(data) ? data : [];
  setStatus("");
  renderCourses();
}

function bindEvents() {
  if (els.form) {
    els.form.addEventListener("submit", (event) => {
      event.preventDefault();
      state.query = els.input ? els.input.value : "";
      renderCourses();
    });
  }

  if (els.input) {
    els.input.addEventListener("input", () => {
      state.query = els.input.value;
      renderCourses();
    });
  }

  if (els.clear) {
    els.clear.addEventListener("click", () => {
      state.query = "";
      if (els.input) {
        els.input.value = "";
        els.input.focus();
      }
      renderCourses();
    });
  }
}

async function init() {
  const user = await requireLogin();
  if (!user) return;

  renderNavbar();
  bindEvents();
  await loadCourses();
}

init().catch(() => {
  setStatus("");
  showToast("Something went wrong loading the library.", "error");
});
