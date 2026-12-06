/*
FILE: js/quiz/results-page.js
PART: 3
PURPOSE: Page script for pages/results.html. Protects the page, loads the attempt named in results.html?attempt=, shows the score (for example 4 / 5 and a percentage) and reviews every question with the correct answer, the student's own answer when it is known, and the explanation. It also sets the Retake link to quiz.html?id=<quiz_id>.
DEPENDS ON: js/core/supabase.js, js/core/guard.js, js/core/ui.js, pages/results.html (ids: results-heading, status-message, results-loading, score-card, score-number, score-percent, score-summary, retake-link, review-box, answers-note, result-list), and the "quiz-answers-<attempt id>" value that js/quiz/quiz-page.js saves in sessionStorage
USED BY: pages/results.html
*/

import { supabase } from "../core/supabase.js";
import { requireLogin } from "../core/guard.js";
import { renderNavbar } from "../core/ui.js";

// The first thing every protected page does: redirect to login if not logged in.
await requireLogin();
await renderNavbar();

const QUIZ_PAGE = "quiz.html?id="; // URL contract

const $ = (id) => document.getElementById(id);
const heading = $("results-heading");
const statusBox = $("status-message");
const loadingEl = $("results-loading");
const scoreCard = $("score-card");
const scoreNumber = $("score-number");
const scorePercent = $("score-percent");
const scoreSummary = $("score-summary");
const retakeLink = $("retake-link");
const reviewBox = $("review-box");
const answersNote = $("answers-note");
const resultList = $("result-list");

// ---------- Messages ----------
// A problem that makes the page unusable: show it and stop.
function fatal(text) {
  loadingEl.hidden = true;
  scoreCard.hidden = true;
  reviewBox.hidden = true;
  statusBox.textContent = text; // textContent: never parsed as HTML
  statusBox.hidden = false;
}

// ---------- Data helpers ----------
// Keep only questions the page can safely show.
function cleanQuestions(rows) {
  const good = [];
  for (const row of rows || []) {
    const options = row.options;
    if (!Array.isArray(options) || options.length < 2) continue;
    if (!options.every((o) => typeof o === "string")) continue;
    if (!Number.isInteger(row.correct_answer)) continue;
    if (row.correct_answer < 0 || row.correct_answer >= options.length) continue;
    good.push({
      id: row.id,
      text: String(row.text || ""),
      options,
      correct_answer: row.correct_answer,
      explanation: row.explanation ? String(row.explanation) : ""
    });
  }
  return good;
}

// quiz-page.js saves { order, answers } in sessionStorage right before redirecting here.
// It exists only in the same browser tab, right after taking the quiz. Otherwise null.
function readStoredAnswers(attemptId) {
  try {
    const raw = sessionStorage.getItem("quiz-answers-" + attemptId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.answers || typeof parsed.answers !== "object") return null;
    return { order: Array.isArray(parsed.order) ? parsed.order : [], answers: parsed.answers };
  } catch (err) {
    return null;
  }
}

// Show the questions in the order the student saw them.
function sortByOrder(list, order) {
  if (order.length === 0) return list;
  const position = new Map(order.map((id, index) => [id, index]));
  const rank = (q) => (position.has(q.id) ? position.get(q.id) : order.length);
  return [...list].sort((a, b) => rank(a) - rank(b));
}

// ---------- Building the page ----------
function answerBox(label, text, kind) {
  const box = document.createElement("div");
  box.className = "quiz-answer" + (kind ? " quiz-answer-" + kind : "");
  const tag = document.createElement("span");
  tag.className = "quiz-answer-label";
  tag.textContent = label;
  box.append(tag, document.createTextNode(text)); // text node: never parsed as HTML
  return box;
}

// stored = { answers } when the student's own answers are known, otherwise null.
function buildItem(question, number, stored) {
  const li = document.createElement("li");
  li.className = "card quiz-result-item";

  const title = document.createElement("p");
  title.className = "quiz-result-question";
  title.textContent = number + ". " + question.text;
  li.appendChild(title);

  const correctText = question.options[question.correct_answer];

  if (stored) {
    const raw = stored.answers[question.id];
    const chosen =
      Number.isInteger(raw) && raw >= 0 && raw < question.options.length ? raw : null;

    if (chosen === question.correct_answer) {
      li.classList.add("quiz-result-correct");
      li.appendChild(answerBox("Your answer (correct)", correctText, "correct"));
    } else {
      li.classList.add("quiz-result-wrong");
      li.appendChild(
        answerBox("Your answer", chosen === null ? "No answer" : question.options[chosen], "wrong")
      );
      li.appendChild(answerBox("Correct answer", correctText, "correct"));
    }
  } else {
    // Own answers are not known (old result): show the correct answer only.
    li.appendChild(answerBox("Correct answer", correctText, "correct"));
  }

  if (question.explanation) {
    const explanation = document.createElement("p");
    explanation.className = "quiz-explanation";
    explanation.textContent = question.explanation;
    li.appendChild(explanation);
  }
  return li;
}

function summaryFor(percent) {
  if (percent >= 80) return "Great work!";
  if (percent >= 50) return "Good effort. Review the explanations below and try again.";
  return "Keep practising. Read the explanations below and retake the quiz.";
}

// ---------- Loading ----------
async function load() {
  const attemptId = new URLSearchParams(window.location.search).get("attempt");
  if (!attemptId) {
    fatal("No result selected. Open a result from your dashboard.");
    return;
  }

  let attempt = null;
  let quiz = null;
  let questions = [];

  try {
    // Row Level Security only lets a student read their own attempts,
    // so someone else's attempt id simply comes back empty.
    const { data: attemptRow, error: attemptError } = await supabase
      .from("attempts")
      .select("id, score, quiz_id, taken_at")
      .eq("id", attemptId)
      .maybeSingle();
    // A malformed id also fails here, and "not found" is the right message for it too.
    if (attemptError && attemptError.code !== "22P02") throw attemptError;
    if (!attemptRow) {
      fatal("Result not found. It may belong to another account.");
      return;
    }
    attempt = attemptRow;

    const { data: quizRow, error: quizError } = await supabase
      .from("quizzes")
      .select("id, title")
      .eq("id", attempt.quiz_id)
      .maybeSingle();
    if (quizError) throw quizError;
    quiz = quizRow;

    const { data: rows, error: questionsError } = await supabase
      .from("questions")
      .select("id, text, options, correct_answer, explanation")
      .eq("quiz_id", attempt.quiz_id);
    if (questionsError) throw questionsError;
    questions = cleanQuestions(rows);
  } catch (err) {
    console.error("results load failed:", err);
    fatal("Could not load your results. Check your connection and refresh the page.");
    return;
  }

  const title = quiz && quiz.title ? quiz.title : "Quiz";
  heading.textContent = "Results: " + title;
  document.title = "Results: " + title + " - Learning Tree";
  retakeLink.href = QUIZ_PAGE + encodeURIComponent(attempt.quiz_id);

  const total = questions.length;
  if (total === 0) {
    // The questions were removed after the attempt was saved.
    scoreNumber.textContent = String(attempt.score);
    scorePercent.textContent = "";
    scoreSummary.textContent = "The questions for this quiz are no longer available.";
    loadingEl.hidden = true;
    scoreCard.hidden = false;
    return;
  }

  const percent = Math.round((attempt.score / total) * 100);
  scoreNumber.textContent = attempt.score + " / " + total;
  scorePercent.textContent = percent + "%";
  scoreSummary.textContent = summaryFor(percent);

  const stored = readStoredAnswers(attempt.id);
  const ordered = stored ? sortByOrder(questions, stored.order) : questions;
  resultList.replaceChildren(...ordered.map((q, index) => buildItem(q, index + 1, stored)));
  answersNote.hidden = stored !== null;

  loadingEl.hidden = true;
  scoreCard.hidden = false;
  reviewBox.hidden = false;
}

await load();