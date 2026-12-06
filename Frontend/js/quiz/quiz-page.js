/*
FILE: js/quiz/quiz-page.js
PART: 3
PURPOSE: Page script for pages/quiz.html. Protects the page, loads the quiz named in quiz.html?id= and its questions, shows one question at a time, runs the countdown from time_limit (auto-submits at zero), marks the answers instantly, saves the score to "attempts" and redirects to results.html?attempt=. The student's chosen answers are handed to the results page through sessionStorage, because "attempts" stores only a score.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/ui.js, pages/quiz.html (ids: quiz-heading, quiz-timer, status-message, quiz-loading, intro-box, intro-info, start-btn, quiz-area, progress-text, progress-fill, question-text, options-list, back-btn, next-btn, submit-btn)
USED BY: pages/quiz.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin } from "../core/guard.js";
import { renderNavbar, showToast } from "../core/ui.js";

// The first thing every protected page does: redirect to login if not logged in.
const user = await requireLogin();
await renderNavbar();

const RESULTS_PAGE = "results.html?attempt="; // URL contract

const $ = (id) => document.getElementById(id);
const heading = $("quiz-heading");
const timerEl = $("quiz-timer");
const statusBox = $("status-message");
const loadingEl = $("quiz-loading");
const introBox = $("intro-box");
const introInfo = $("intro-info");
const startBtn = $("start-btn");
const quizArea = $("quiz-area");
const progressText = $("progress-text");
const progressFill = $("progress-fill");
const questionText = $("question-text");
const optionsList = $("options-list");
const backBtn = $("back-btn");
const nextBtn = $("next-btn");
const submitBtn = $("submit-btn");

// ---------- State ----------
let quiz = null;
let questions = [];      // [{ id, text, options, correct_answer }]
let answers = {};        // question id -> chosen option index
let current = 0;
let endTime = 0;         // timestamp (ms) when the countdown ends
let timerId = null;
let started = false;
let finished = false;
let submitting = false;
let warnedUnanswered = false;

// ---------- Messages ----------
function showMessage(text) {
  statusBox.textContent = text; // textContent: never parsed as HTML
  statusBox.hidden = false;
}

function clearMessage() {
  statusBox.hidden = true;
  statusBox.textContent = "";
}

// A problem that makes the quiz unusable: show it and stop.
function fatal(text) {
  loadingEl.hidden = true;
  introBox.hidden = true;
  quizArea.hidden = true;
  showMessage(text);
}

// ---------- Loading ----------
// Keep only questions the page can safely show and mark.
function cleanQuestions(rows) {
  const good = [];
  for (const row of rows || []) {
    const options = row.options;
    if (!Array.isArray(options) || options.length < 2) continue;
    if (!options.every((o) => typeof o === "string")) continue;
    if (!Number.isInteger(row.correct_answer)) continue;
    if (row.correct_answer < 0 || row.correct_answer >= options.length) continue;
    good.push({ id: row.id, text: String(row.text || ""), options, correct_answer: row.correct_answer });
  }
  return good;
}

async function load() {
  const quizId = new URLSearchParams(window.location.search).get("id");
  if (!quizId) {
    fatal("No quiz selected. Open a quiz from your course page.");
    return;
  }

  try {
    const { data: quizRow, error: quizError } = await supabase
      .from("quizzes")
      .select("id, title, time_limit")
      .eq("id", quizId)
      .maybeSingle();
    // A malformed id also fails here, and "not found" is the right message for it too.
    if (quizError && quizError.code !== "22P02") throw quizError;
    if (!quizRow) {
      fatal("Quiz not found. It may have been removed.");
      return;
    }

    const { data: rows, error: questionsError } = await supabase
      .from("questions")
      .select("id, text, options, correct_answer")
      .eq("quiz_id", quizRow.id);
    if (questionsError) throw questionsError;

    quiz = quizRow;
    questions = cleanQuestions(rows);
  } catch (err) {
    console.error("quiz load failed:", err);
    fatal("Could not load the quiz. Check your connection and refresh the page.");
    return;
  }

  heading.textContent = quiz.title || "Quiz";
  document.title = (quiz.title || "Quiz") + " - Learning Tree";

  if (questions.length === 0) {
    fatal("This quiz has no questions yet. Please check back later.");
    return;
  }

  const minutes = Number(quiz.time_limit) > 0 ? Number(quiz.time_limit) : 0;
  const count = questions.length + (questions.length === 1 ? " question" : " questions");
  introInfo.textContent = count + " | " + (minutes ? "Time limit: " + minutes + " minutes" : "No time limit");

  loadingEl.hidden = true;
  introBox.hidden = false;
  startBtn.focus();
}

// ---------- Timer ----------
function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function tick() {
  const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  timerEl.textContent = formatTime(left);
  timerEl.classList.toggle("quiz-timer-warning", left <= 120 && left > 30);
  timerEl.classList.toggle("quiz-timer-danger", left <= 30);

  if (left === 0) {
    stopTimer();
    showToast("Time is up. Submitting your answers...", "warning");
    submit(true);
  }
}

function startTimer(minutes) {
  endTime = Date.now() + minutes * 60 * 1000; // absolute end time, so a slow phone cannot drift
  timerEl.hidden = false;
  tick();
  timerId = setInterval(tick, 1000);
}

// ---------- Showing a question ----------
function selectOption(question, index) {
  answers[question.id] = index;
  optionsList.querySelectorAll(".quiz-option").forEach((label, i) => {
    label.classList.toggle("quiz-option-selected", i === index);
  });
  // Answering again cancels the "unanswered" warning.
  warnedUnanswered = false;
  submitBtn.textContent = "Submit";
}

function render() {
  const question = questions[current];
  const last = current === questions.length - 1;

  progressText.textContent = "Question " + (current + 1) + " of " + questions.length;
  progressFill.style.width = ((current + 1) / questions.length) * 100 + "%";
  questionText.textContent = question.text;

  const items = question.options.map((optionText, index) => {
    const li = document.createElement("li");
    const label = document.createElement("label");
    label.className = "quiz-option";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "answer";
    input.value = String(index);
    input.checked = answers[question.id] === index;
    input.addEventListener("change", () => selectOption(question, index));

    const span = document.createElement("span");
    span.textContent = optionText; // textContent: never parsed as HTML

    label.append(input, span);
    if (input.checked) label.classList.add("quiz-option-selected");
    li.appendChild(label);
    return li;
  });
  optionsList.replaceChildren(...items);

  backBtn.disabled = current === 0;
  nextBtn.hidden = last;
  submitBtn.hidden = !last;
}

// ---------- Submitting ----------
function setBusy(busy) {
  submitting = busy;
  backBtn.disabled = busy || current === 0;
  nextBtn.disabled = busy;
  submitBtn.disabled = busy;
  submitBtn.textContent = busy ? "Submitting..." : warnedUnanswered ? "Submit anyway" : "Submit";
  optionsList.querySelectorAll("input").forEach((input) => { input.disabled = busy; });
}

async function submit(auto) {
  if (submitting || finished) return;
  clearMessage();

  const unanswered = questions.filter((q) => answers[q.id] === undefined).length;
  if (!auto && unanswered > 0 && !warnedUnanswered) {
    warnedUnanswered = true;
    submitBtn.textContent = "Submit anyway";
    showToast(
      "You have " + unanswered + " unanswered " + (unanswered === 1 ? "question" : "questions") +
        ". Press Submit again to finish anyway.",
      "warning"
    );
    return;
  }

  stopTimer();
  setBusy(true);

  // Mark instantly: one point for each correct answer. Unanswered counts as wrong.
  let score = 0;
  for (const q of questions) {
    if (answers[q.id] === q.correct_answer) score += 1;
  }

  try {
    const { data, error } = await supabase
      .from("attempts")
      .insert({ user_id: user.id, quiz_id: quiz.id, score })
      .select("id")
      .single();
    if (error) throw error;

    // Hand the chosen answers to the results page ("attempts" stores only the score).
    try {
      sessionStorage.setItem(
        "quiz-answers-" + data.id,
        JSON.stringify({ order: questions.map((q) => q.id), answers })
      );
    } catch (storageError) {
      // Storage can be blocked in private mode. Results still work without it.
    }

    finished = true;
    window.location.replace(RESULTS_PAGE + encodeURIComponent(data.id));
  } catch (err) {
    console.error("attempt save failed:", err);
    setBusy(false);
    // Make sure the Submit button is reachable for a retry, even after an automatic submit.
    nextBtn.hidden = true;
    submitBtn.hidden = false;
    const text = String((err && err.message) || "").toLowerCase();
    if (text.includes("row-level security")) {
      showMessage("Your score could not be saved because of a permission problem. Tell your lecturer.");
    } else {
      showMessage("Your score could not be saved. Check your connection and press Submit to try again.");
    }
  }
}

// ---------- Events ----------
startBtn.addEventListener("click", () => {
  started = true;
  introBox.hidden = true;
  quizArea.hidden = false;
  const minutes = Number(quiz.time_limit) > 0 ? Number(quiz.time_limit) : 0;
  if (minutes) startTimer(minutes);
  render();
  questionText.scrollIntoView({ block: "nearest" });
});

backBtn.addEventListener("click", () => {
  if (current > 0) {
    current -= 1;
    render();
  }
});

nextBtn.addEventListener("click", () => {
  if (current < questions.length - 1) {
    current += 1;
    render();
  }
});

submitBtn.addEventListener("click", () => submit(false));

// Warn before leaving a quiz in progress (the browser shows its own wording).
window.addEventListener("beforeunload", (event) => {
  if (started && !finished) {
    event.preventDefault();
    event.returnValue = "";
  }
});

await load();