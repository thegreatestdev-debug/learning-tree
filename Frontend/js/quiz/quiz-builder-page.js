/*
FILE: js/quiz/quiz-builder-page.js
PART: 3
PURPOSE: Page script for pages/quiz-builder.html. Protects the page (lecturer or admin only), builds the navbar, fills the course list, adds and removes question cards, checks every field, then saves the quiz to "quizzes" and its questions to "questions". If saving the questions fails, the half-saved quiz is deleted again.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/ui.js, pages/quiz-builder.html (ids: builder-form, form-message, saved-box, quiz-link, course-select, quiz-title, time-limit, questions-container, add-question-btn, save-btn, question-template)
USED BY: pages/quiz-builder.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin, requireRole } from "../core/guard.js";
import { renderNavbar, showToast } from "../core/ui.js";

// Every page starts with requireLogin(); lecturer/admin pages then call requireRole().
await requireLogin();
await requireRole("lecturer"); // admins are allowed too; students go to dashboard.html?denied=1
await renderNavbar();

const MAX_QUESTIONS = 50;
let questionCounter = 0;

const form = document.getElementById("builder-form");
const messageBox = document.getElementById("form-message");
const savedBox = document.getElementById("saved-box");
const quizLink = document.getElementById("quiz-link");
const courseSelect = document.getElementById("course-select");
const titleInput = document.getElementById("quiz-title");
const timeInput = document.getElementById("time-limit");
const container = document.getElementById("questions-container");
const addBtn = document.getElementById("add-question-btn");
const saveBtn = document.getElementById("save-btn");
const template = document.getElementById("question-template");

// ---------- Messages ----------
function clearMessage() {
  messageBox.hidden = true;
  messageBox.textContent = "";
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
}

function showMessage(text, field) {
  messageBox.textContent = text; // textContent: never parsed as HTML
  messageBox.className = "quiz-message quiz-message-error";
  messageBox.hidden = false;
  showToast(text, "error"); // also visible if the message box is scrolled out of view
  if (field) {
    field.setAttribute("aria-invalid", "true");
    field.focus();
  } else {
    messageBox.scrollIntoView({ block: "nearest" });
  }
}

function fail(error, field) {
  return { error, field };
}

// ---------- Question cards ----------
function cards() {
  return Array.from(container.querySelectorAll("[data-question]"));
}

function renumber() {
  cards().forEach((card, index) => {
    card.querySelector('[data-field="heading"]').textContent = "Question " + (index + 1);
  });
}

function addQuestion() {
  if (cards().length >= MAX_QUESTIONS) {
    showToast("A quiz can have at most " + MAX_QUESTIONS + " questions.", "warning");
    return null;
  }
  questionCounter += 1;
  const fragment = template.content.cloneNode(true);
  const card = fragment.querySelector("[data-question]");
  // A separate radio group per card, so every question keeps its own correct answer.
  card.querySelectorAll('[data-field="correct"]').forEach((radio) => {
    radio.name = "correct-" + questionCounter;
  });
  container.appendChild(fragment);
  renumber();
  return card;
}

container.addEventListener("click", (event) => {
  const button = event.target.closest('[data-action="remove"]');
  if (!button) return;
  if (cards().length <= 1) {
    showToast("A quiz needs at least one question.", "warning");
    return;
  }
  button.closest("[data-question]").remove();
  renumber();
});

// ---------- Reading and checking the form ----------
// Returns { questions } or { error, field }.
function readQuestions() {
  const questions = [];
  const list = cards();

  for (let i = 0; i < list.length; i++) {
    const card = list[i];
    const n = i + 1;
    const textEl = card.querySelector('[data-field="text"]');
    const explanationEl = card.querySelector('[data-field="explanation"]');
    const optionEls = Array.from(card.querySelectorAll('[data-field="option"]'));
    const radioEls = Array.from(card.querySelectorAll('[data-field="correct"]'));

    const text = textEl.value.trim();
    if (!text) return fail("Question " + n + ": type the question text.", textEl);

    // Keep only filled options; remember where the ticked one ends up in that shorter list.
    const chosenSlot = radioEls.findIndex((radio) => radio.checked);
    const options = [];
    let correct = -1;
    optionEls.forEach((el, slot) => {
      const value = el.value.trim();
      if (!value) return;
      if (slot === chosenSlot) correct = options.length;
      options.push(value);
    });

    if (options.length < 2) {
      return fail("Question " + n + ": fill in at least two answer options.", optionEls[0]);
    }
    if (chosenSlot === -1) {
      return fail("Question " + n + ": tick the correct answer.", radioEls[0]);
    }
    if (correct === -1) {
      return fail(
        "Question " + n + ": the option you ticked is empty. Fill it in or tick another one.",
        optionEls[chosenSlot]
      );
    }
    const lower = options.map((o) => o.toLowerCase());
    if (new Set(lower).size !== lower.length) {
      return fail("Question " + n + ": two options are the same.", optionEls[0]);
    }

    const explanation = explanationEl.value.trim();
    if (!explanation) {
      return fail("Question " + n + ": write a short explanation.", explanationEl);
    }

    questions.push({ text, options, correct_answer: correct, explanation });
  }
  return { questions };
}

// Empty or 0 means "no time limit" and is saved as null.
function readTimeLimit() {
  const raw = timeInput.value.trim();
  if (raw === "") return { value: null };
  const number = Number(raw);
  if (!Number.isInteger(number) || number < 0 || number > 180) {
    return { error: "Time limit must be a whole number from 0 to 180 minutes." };
  }
  return { value: number === 0 ? null : number };
}

// ---------- Courses ----------
async function loadCourses() {
  try {
    const { data, error } = await supabase.from("courses").select("id, title, code").order("title");
    if (error) throw error;

    courseSelect.replaceChildren();
    if (!data || data.length === 0) {
      courseSelect.appendChild(new Option("No courses yet", ""));
      courseSelect.disabled = true;
      saveBtn.disabled = true;
      showMessage("There are no courses yet. A course must exist before you can build a quiz.");
      return;
    }

    courseSelect.appendChild(new Option("Choose a course", ""));
    for (const course of data) {
      const label = course.code ? course.code + ": " + course.title : course.title;
      courseSelect.appendChild(new Option(label, course.id)); // Option uses text, not HTML
    }
  } catch (err) {
    console.error("courses load failed:", err);
    courseSelect.replaceChildren(new Option("Could not load courses", ""));
    courseSelect.disabled = true;
    saveBtn.disabled = true;
    showMessage("Could not load the courses. Check your connection and refresh the page.");
  }
}

// ---------- Saving ----------
function friendlySaveError(err) {
  const text = String((err && err.message) || "").toLowerCase();
  if (err && err.code === "PGRST205") {
    return "The database setup is incomplete (a table is missing). Run the Part 3 setup SQL in Supabase.";
  }
  if (text.includes("row-level security")) {
    return "You do not have permission to save quizzes. Ask an admin to make you a lecturer.";
  }
  if (text.includes("failed to fetch") || text.includes("network")) {
    return "No internet connection. Check your data and try again.";
  }
  return "Could not save the quiz. Please try again.";
}

function showSaved(quizId) {
  form.hidden = true;
  messageBox.hidden = true;
  quizLink.href = "quiz.html?id=" + encodeURIComponent(quizId); // URL contract
  savedBox.hidden = false;
  showToast("Quiz saved.", "success");
  window.scrollTo(0, 0);
}

async function onSubmit(event) {
  event.preventDefault();
  clearMessage();

  const courseId = courseSelect.value;
  if (!courseId) return showMessage("Choose a course for this quiz.", courseSelect);

  const title = titleInput.value.trim();
  if (!title) return showMessage("Type a title for the quiz.", titleInput);

  const time = readTimeLimit();
  if (time.error) return showMessage(time.error, timeInput);

  const parsed = readQuestions();
  if (parsed.error) return showMessage(parsed.error, parsed.field);

  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";

  let quizId = null;
  try {
    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .insert({ course_id: courseId, title, time_limit: time.value })
      .select("id")
      .single();
    if (quizError) throw quizError;
    quizId = quiz.id;

    const rows = parsed.questions.map((q) => ({
      quiz_id: quizId,
      text: q.text,
      options: q.options, // JSON array of strings
      correct_answer: q.correct_answer, // index into options
      explanation: q.explanation
    }));
    const { error: questionsError } = await supabase.from("questions").insert(rows);
    if (questionsError) throw questionsError;

    showSaved(quizId);
  } catch (err) {
    console.error("quiz save failed:", err);
    if (quizId) {
      // Do not leave a quiz with no questions behind.
      await supabase.from("quizzes").delete().eq("id", quizId);
    }
    showMessage(friendlySaveError(err));
    saveBtn.disabled = false;
    saveBtn.textContent = "Save quiz";
  }
}

// ---------- Start ----------
addBtn.addEventListener("click", () => {
  const card = addQuestion();
  if (card) card.querySelector('[data-field="text"]').focus();
});
form.addEventListener("submit", onSubmit);
addQuestion(); // start with one empty question
await loadCourses();