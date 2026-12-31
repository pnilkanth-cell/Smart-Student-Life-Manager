// ==========================================================
// attendance-logic.js — Attendance Manager: data rules and calculations
//
// Like expense-logic.js and task-logic.js, this file contains NO code
// that touches the page (no getElementById, no forms, no buttons).
// That means:
//   • Every function can be tested in the console with made-up numbers.
//   • The dashboard (Step 8) can load it safely, because it does not
//     expect an attendance form to exist.
// The page code (form, cards, buttons) stays in attendance.js.
//
// Needs storage.js loaded BEFORE it (it uses loadData and STORAGE_KEYS).
//
// Sections:
//   1. Settings
//   2. Calculations (only math, nothing about the page)
//   3. Checking and loading saved subjects
//   4. Summary helpers
// ==========================================================


// ---------- 1. SETTINGS ----------
// Every script on a page shares ONE global space, so this name must not
// be declared anywhere else.
const WARNING_MARGIN = 5;    // "close to limit" = within 5 points above target


// ---------- 2. CALCULATIONS ----------
// These functions take plain numbers and return plain results.
// They don't touch the page or LocalStorage, so they are easy to test.

// Attendance percentage, rounded DOWN to one decimal. Example: 66.6
function calculatePercentage(attended, missed) {
  const total = attended + missed;

  // Avoid dividing by zero when no lectures are recorded yet
  if (total === 0) {
    return 0;
  }

  // Multiply first, divide last: this keeps the math exact
  return Math.floor((attended * 1000) / total) / 10;
}


// How many lectures in a row must be attended to reach the target?
//   0     → already at or above the target
//   null  → impossible (a 100% target after a missed lecture)
//   other → the number of lectures needed
function calculateLecturesNeeded(attended, missed, target) {
  const total = attended + missed;

  // Already at or above the target. We compare "attended × 100" with
  // "target × total" instead of using percentages, so there are no
  // decimal rounding errors.
  if (attended * 100 >= target * total) {
    return 0;
  }

  // Dividing by (100 − target) would divide by zero when target is 100
  if (target >= 100) {
    return null;
  }

  // Math.ceil rounds UP: you can't attend half a lecture
  return Math.ceil((target * total - 100 * attended) / (100 - target));
}


// How many more lectures can be missed while staying at or above the target?
//   0     → already below the target, or exactly on it (no room to miss)
//   other → the number of lectures that can safely be missed
function calculateSafeMisses(attended, missed, target) {
  const total = attended + missed;

  // Below the target: no lectures can be missed safely.
  if (attended * 100 < target * total) {
    return 0;
  }

  // Math.floor rounds DOWN: you can't safely miss half a lecture.
  // target is always 1 to 100, so we never divide by zero here.
  return Math.floor((attended * 100 - target * total) / target);
}


// Returns "none", "danger", "warning" or "safe"
function getAttendanceStatus(attended, missed, target) {
  const total = attended + missed;

  if (total === 0) {
    return "none";
  }

  // Below the target
  if (attended * 100 < target * total) {
    return "danger";
  }

  // At or above the target, but within WARNING_MARGIN points of it.
  // "attended < total" means below 100%, so a perfect record is "safe".
  if (attended * 100 < (target + WARNING_MARGIN) * total && attended < total) {
    return "warning";
  }

  return "safe";
}


// Overall percentage across ALL subjects (total attended ÷ total lectures)
function calculateOverallPercentage(subjects) {
  let totalAttended = 0;
  let totalMissed = 0;

  subjects.forEach(function (subject) {
    totalAttended += subject.attended;
    totalMissed += subject.missed;
  });

  return calculatePercentage(totalAttended, totalMissed);
}


// ---------- 3. CHECKING AND LOADING SAVED SUBJECTS ----------

// Checks that one saved item really looks like a subject. If the saved
// data was damaged or edited by hand, bad items are skipped instead of
// crashing the page with errors like "NaN%".
function isValidSubject(item) {
  return item !== null                       // typeof null is "object", so check it first
    && typeof item === "object"
    && typeof item.id === "string"
    && typeof item.name === "string" && item.name.trim() !== ""
    && Number.isInteger(item.attended) && item.attended >= 0
    && Number.isInteger(item.missed) && item.missed >= 0
    && Number.isInteger(item.target) && item.target >= 1 && item.target <= 100;
}

// The one place that reads the subject list from LocalStorage. The
// attendance page and the dashboard both call this, so both skip
// damaged items.
function loadSubjects() {
  return loadData(STORAGE_KEYS.subjects).filter(isValidSubject);
}


// ---------- 4. SUMMARY HELPERS ----------
// Used by the summary strip on the Attendance page AND by the dashboard,
// so both always show the same numbers.

// True once at least one lecture has been recorded in any subject.
// Until then the page shows "–" instead of a misleading "0%".
function hasRecordedLectures(subjects) {
  return subjects.some(function (subject) {
    return subject.attended + subject.missed > 0;
  });
}

// How many subjects are below THEIR OWN target (status "danger")
function countSubjectsBelowTarget(subjects) {
  return subjects.filter(function (subject) {
    return getAttendanceStatus(subject.attended, subject.missed, subject.target) === "danger";
  }).length;
}