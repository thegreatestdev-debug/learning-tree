/*
FILE: js/library/upload-material.js
PART: 2
PURPOSE: Page script for the upload-material page. Verifies the user is a lecturer/admin, uploads the chosen file to the "materials" Storage bucket, inserts a materials row for the course, and redirects back to the course page.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/auth.js, js/core/ui.js
USED BY: pages/upload-material.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin } from "../core/guard.js";
import { getRole } from "../core/auth.js";
import { renderNavbar, showToast } from "../core/ui.js";

const MATERIALS_BUCKET = "materials";
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const els = {
  form: document.getElementById("lib-upload-form"),
  title: document.getElementById("lib-material-title"),
  type: document.getElementById("lib-material-type"),
  file: document.getElementById("lib-material-file"),
  submit: document.getElementById("lib-submit"),
  cancel: document.getElementById("lib-cancel"),
  progress: document.getElementById("lib-progress"),
  progressBar: document.getElementById("lib-progress-bar"),
  error: document.getElementById("lib-error"),
  courseLabel: document.getElementById("lib-course-label"),
};

function getCourseId() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  return id && id.trim() ? id.trim() : null;
}

function showError(message) {
  if (!els.error) return;
  els.error.hidden = false;
  els.error.textContent = message;
}

function clearError() {
  if (!els.error) return;
  els.error.hidden = true;
  els.error.textContent = "";
}

function isManager(role) {
  return role === "lecturer" || role === "admin";
}

function sanitizeFileName(name) {
  const base = (name || "file").split(/[\\/]/).pop() || "file";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
}

function setBusy(busy) {
  if (els.submit) {
    els.submit.disabled = busy;
    els.submit.textContent = busy ? "Uploading…" : "Upload material";
  }
  if (els.cancel) {
    els.cancel.setAttribute("aria-disabled", busy ? "true" : "false");
    els.cancel.style.pointerEvents = busy ? "none" : "";
    els.cancel.style.opacity = busy ? "0.6" : "";
  }
}

function setProgress(percent) {
  if (!els.progress || !els.progressBar) return;
  if (percent <= 0) {
    els.progress.hidden = true;
    els.progressBar.style.width = "0%";
    return;
  }
  els.progress.hidden = false;
  els.progressBar.style.width = `${Math.min(100, Math.max(0, percent))}%`;
}

function validate(courseId) {
  if (!courseId) {
    showError("No course was specified. Open this page from a course first.");
    return null;
  }
  const title = els.title ? els.title.value.trim() : "";
  const type = els.type ? els.type.value : "";
  const file = els.file && els.file.files ? els.file.files[0] : null;

  if (!title) {
    showError("Please enter a title for the material.");
    return null;
  }
  if (!file) {
    showError("Please choose a file to upload.");
    return null;
  }
  if (file.size > MAX_FILE_BYTES) {
    showError("That file is too large. The maximum size is 25 MB.");
    return null;
  }

  return { courseId, title, type, file };
}

async function uploadMaterial(courseId, title, type, file) {
  const safeName = sanitizeFileName(file.name);
  const objectPath = `${courseId}/${Date.now()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(MATERIALS_BUCKET)
    .upload(objectPath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || "application/octet-stream",
    });

  if (uploadError) {
    console.error("storage upload failed:", uploadError);
    throw new Error("upload-failed");
  }

  const { data: inserted, error: insertError } = await supabase
    .from("materials")
    .insert({
      course_id: courseId,
      title,
      type,
      file_url: objectPath,
    })
    .select("id, course_id, title, type, file_url")
    .single();

  if (insertError) {
    console.error("materials insert failed:", insertError);
    throw new Error("insert-failed");
  }

  return inserted;
}

async function onSubmit(event) {
  event.preventDefault();
  clearError();

  const courseId = getCourseId();
  const payload = validate(courseId);
  if (!payload) return;

  const user = await requireLogin();
  if (!user) return;

  setBusy(true);
  setProgress(35);

  try {
    await uploadMaterial(payload.courseId, payload.title, payload.type, payload.file);
    setProgress(100);
    showToast("Material uploaded.", "success");
    window.location.href = `course.html?id=${encodeURIComponent(payload.courseId)}`;
  } catch (err) {
    setProgress(0);
    setBusy(false);
    const message =
      err && err.message === "upload-failed"
        ? "Upload failed. Check your connection and try again."
        : "The file uploaded but could not be saved. Please try again.";
    showError(message);
    showToast(message, "error");
  }
}

async function init() {
  const user = await requireLogin();
  if (!user) return;

  renderNavbar();

  const role = await getRole();
  if (!isManager(role)) {
    window.location.href = "courses.html";
    return;
  }

  const courseId = getCourseId();
  if (!courseId) {
    showError("No course was specified. Go back to the courses list and open a course first.");
    if (els.form) els.form.hidden = true;
    return;
  }

  if (els.cancel) {
    els.cancel.href = `course.html?id=${encodeURIComponent(courseId)}`;
  }

  if (els.form) {
    els.form.addEventListener("submit", onSubmit);
  }
}

init().catch(() => {
  showError("Something went wrong loading the upload page. Please try again.");
});
