/*
FILE: js/library/course.js
PART: 2
PURPOSE: Page script for course detail. Reads ?id=, loads the course, its materials, and its quizzes, renders them with escaped DOM, and reveals the upload action for lecturers/admins.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/auth.js, js/core/ui.js
USED BY: pages/course.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin } from "../core/guard.js";
import { getRole } from "../core/auth.js";
import { renderNavbar, showToast } from "../core/ui.js";

const MATERIALS_BUCKET = "materials";

const els = {
  status: document.getElementById("lib-status"),
  detail: document.getElementById("lib-course-detail"),
  code: document.getElementById("lib-course-code"),
  title: document.getElementById("lib-course-title"),
  desc: document.getElementById("lib-course-desc"),
  uploadLink: document.getElementById("lib-upload-link"),
  materialsEmpty: document.getElementById("lib-materials-empty"),
  materialsList: document.getElementById("lib-materials-list"),
  quizzesEmpty: document.getElementById("lib-quizzes-empty"),
  quizzesList: document.getElementById("lib-quizzes-list"),
  error: document.getElementById("lib-error"),
};

function getCourseId() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  return id && id.trim() ? id.trim() : null;
}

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

function showError(message) {
  setStatus("");
  if (!els.error) return;
  els.error.hidden = false;
  els.error.textContent = message;
}

function isManager(role) {
  return role === "lecturer" || role === "admin";
}

function resolveMaterialUrl(fileUrl) {
  if (!fileUrl) return null;
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  const { data } = supabase.storage.from(MATERIALS_BUCKET).getPublicUrl(fileUrl);
  return data && data.publicUrl ? data.publicUrl : null;
}

function buildMaterialItem(material) {
  const item = document.createElement("li");
  item.className = "lib-list-item";

  const main = document.createElement("div");
  main.className = "lib-list-item-main";

  const title = document.createElement("p");
  title.className = "lib-list-item-title";
  title.textContent = material.title || "Untitled material";
  main.appendChild(title);

  if (material.type) {
    const meta = document.createElement("span");
    meta.className = "lib-list-item-meta";
    meta.textContent = material.type;
    main.appendChild(meta);
  }

  const actions = document.createElement("div");
  actions.className = "lib-list-item-actions";

  const url = resolveMaterialUrl(material.file_url);
  if (url) {
    const openLink = document.createElement("a");
    openLink.className = "lib-link-btn";
    openLink.href = url;
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.textContent = "Open";
    actions.appendChild(openLink);

    const downloadLink = document.createElement("a");
    downloadLink.className = "lib-link-btn";
    downloadLink.href = url;
    downloadLink.target = "_blank";
    downloadLink.rel = "noopener noreferrer";
    downloadLink.setAttribute("download", material.title || "material");
    downloadLink.textContent = "Download";
    actions.appendChild(downloadLink);
  } else {
    const missing = document.createElement("span");
    missing.className = "lib-list-item-meta";
    missing.textContent = "File unavailable";
    actions.appendChild(missing);
  }

  item.appendChild(main);
  item.appendChild(actions);
  return item;
}

function buildQuizItem(quiz) {
  const item = document.createElement("li");
  item.className = "lib-list-item";

  const main = document.createElement("div");
  main.className = "lib-list-item-main";

  const title = document.createElement("p");
  title.className = "lib-list-item-title";
  title.textContent = quiz.title || "Untitled quiz";
  main.appendChild(title);

  if (quiz.time_limit) {
    const meta = document.createElement("span");
    meta.className = "lib-list-item-meta";
    meta.textContent = `${quiz.time_limit} min`;
    main.appendChild(meta);
  }

  const actions = document.createElement("div");
  actions.className = "lib-list-item-actions";

  const link = document.createElement("a");
  link.className = "lib-link-btn";
  link.href = `quiz.html?id=${encodeURIComponent(quiz.id)}`;
  link.textContent = "Start quiz";
  actions.appendChild(link);

  item.appendChild(main);
  item.appendChild(actions);
  return item;
}

function renderCourse(course) {
  if (els.code) {
    els.code.textContent = course.code || "";
    els.code.hidden = !course.code;
  }
  if (els.title) els.title.textContent = course.title || "Untitled course";
  if (els.desc) {
    els.desc.textContent = course.description || "";
    els.desc.hidden = !course.description;
  }
  if (els.detail) els.detail.hidden = false;
}

function renderMaterials(materials) {
  if (!els.materialsList) return;
  els.materialsList.replaceChildren();
  for (const material of materials) {
    els.materialsList.appendChild(buildMaterialItem(material));
  }
  if (els.materialsEmpty) els.materialsEmpty.hidden = materials.length !== 0;
}

function renderQuizzes(quizzes) {
  if (!els.quizzesList) return;
  els.quizzesList.replaceChildren();
  for (const quiz of quizzes) {
    els.quizzesList.appendChild(buildQuizItem(quiz));
  }
  if (els.quizzesEmpty) els.quizzesEmpty.hidden = quizzes.length !== 0;
}

async function loadCourseData(courseId, role) {
  const [courseRes, materialsRes, quizzesRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, title, code, description")
      .eq("id", courseId)
      .maybeSingle(),
    supabase
      .from("materials")
      .select("id, course_id, title, type, file_url")
      .eq("course_id", courseId)
      .order("title", { ascending: true }),
    supabase
      .from("quizzes")
      .select("id, course_id, title, time_limit")
      .eq("course_id", courseId)
      .order("title", { ascending: true }),
  ]);

  if (courseRes.error || !courseRes.data) {
    showError("Course not found or you do not have access to it.");
    return;
  }

  setStatus("");
  renderCourse(courseRes.data);

  if (els.uploadLink && isManager(role)) {
    els.uploadLink.hidden = false;
    els.uploadLink.href = `upload-material.html?id=${encodeURIComponent(courseId)}`;
  }

  if (materialsRes.error) {
    console.error("materials query failed:", materialsRes.error);
    showToast("Could not load materials.", "error");
    if (els.materialsEmpty) {
      els.materialsEmpty.hidden = false;
      els.materialsEmpty.textContent = "Materials could not be loaded (check the materials table).";
    }
  } else {
    renderMaterials(Array.isArray(materialsRes.data) ? materialsRes.data : []);
  }

  if (quizzesRes.error) {
    console.error("quizzes query failed:", quizzesRes.error);
    showToast("Could not load quizzes.", "error");
  } else {
    renderQuizzes(Array.isArray(quizzesRes.data) ? quizzesRes.data : []);
  }
}

async function init() {
  const user = await requireLogin();
  if (!user) return;

  renderNavbar();

  const courseId = getCourseId();
  if (!courseId) {
    showError("No course was specified. Go back to the courses list and pick one.");
    return;
  }

  const role = await getRole();
  await loadCourseData(courseId, role);
}

init().catch(() => {
  showError("Something went wrong loading this course. Please try again.");
});
