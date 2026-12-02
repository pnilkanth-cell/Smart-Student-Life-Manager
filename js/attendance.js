// ==========================================================
// attendance.js — Attendance Manager
//
// Sections:
//   1. Settings
//   2. Calculations (only math, nothing about the page)
//   3. Limits and page elements
//   4. Data (loading and checking saved subjects)
//   5. Showing things on the page
//   6. The add-subject form
//   7. CARD BUTTONS: ATTENDED AND MISSED
//   8. Edit subject (pop-up window)
//   9. DELETE SUBJECT (CONFIRMATION POP-UP)
//   10. Start-up
//
// ==========================================================


// ---------- 1. SETTINGS ----------
const DEFAULT_TARGET = 75;   // target % used when a subject has none
const WARNING_MARGIN = 5;    // "close to limit" = within 5 points above target


// ---------- 2. CALCULATIONS ----------
// These functions take plain numbers and return plain results.
// They don't touch the page or LocalStorage, so they are easy to test.
// Dashboard (Step 8) will reuse them too.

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
  // (Same whole-number comparison as the other functions, so no
  //  decimal rounding errors.)
  if (attended * 100 < target * total) {
    return 0;
  }

  // Math.floor rounds DOWN: you can't safely miss half a lecture.
  // target is always 1 to 100, so we never divide by zero here.
  return Math.floor((attended * 100 - target * total) / target);
}


// Returns "none", "danger", "warning" or "safe" (see the status table)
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

// ==========================================================
// NEW IN 5.4 — everything below goes UNDER the calculations
// ==========================================================


// ---------- 3. LIMITS AND PAGE ELEMENTS ----------
const MAX_NAME_LENGTH = 50;    // same limit as maxlength in the HTML
const MAX_LECTURES = 1000;     // largest attended/missed count we accept

// Find each page element ONCE and keep it in a variable.
// These ids must match attendance.html exactly (we checked them in 5.2).
const pageAlert = document.getElementById("page-alert");
const statTotalSubjects = document.getElementById("stat-total-subjects");
const statOverall = document.getElementById("stat-overall");
const statBelowTarget = document.getElementById("stat-below-target");
const subjectForm = document.getElementById("subject-form");
const nameInput = document.getElementById("subject-name");
const targetInput = document.getElementById("subject-target");
const attendedInput = document.getElementById("subject-attended");
const missedInput = document.getElementById("subject-missed");
const emptyState = document.getElementById("empty-state");
const subjectList = document.getElementById("subject-list");


// ---------- 4. DATA ----------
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

// "subjects" is the ONE list the whole page works with.
// It is loaded from LocalStorage when the page opens, and every change
// we make later is saved back with saveData().
// ("let" instead of "const" because we will replace the whole list.)
let subjects = loadData(STORAGE_KEYS.subjects).filter(isValidSubject);

// Is there already a subject with this name? Ignores capital letters,
// so "maths" and "Maths" count as the same. ignoreId is for editing
// (5.6): a subject must not clash with ITSELF.
function subjectNameExists(name, ignoreId) {
  const wanted = name.trim().toLowerCase();

  return subjects.some(function (subject) {
    return subject.id !== ignoreId && subject.name.trim().toLowerCase() === wanted;
  });
}


// ---------- 5. SHOWING THINGS ON THE PAGE ----------

// Connects each status from 5.1 to a colour word and a badge label.
// The colour word builds the class names: "badge-" + color,
// "progress-" + color, "message-" + color (see 5.3).
const STATUS_INFO = {
  none:    { color: "info",    label: "No lectures yet" },
  danger:  { color: "danger",  label: "Below target" },
  warning: { color: "warning", label: "Close to limit" },
  safe:    { color: "success", label: "On track" }
};

// "1 lecture" but "2 lectures"
function lectureWord(count) {
  return count === 1 ? "lecture" : "lectures";
}

// The advice line on a card. Only ONE of these ever applies (see 5.1).
function getAdviceMessage(subject, status) {
  if (status === "none") {
    return "No lectures recorded yet";
  }

  const needed = calculateLecturesNeeded(subject.attended, subject.missed, subject.target);

  if (needed === null) {
    return "A " + subject.target + "% target can't be reached after a missed lecture";
  }

  if (needed > 0) {
    return "Attend the next " + needed + " " + lectureWord(needed) +
           " to reach " + subject.target + "%";
  }

  const safeMisses = calculateSafeMisses(subject.attended, subject.missed, subject.target);

  if (safeMisses > 0) {
    return "You can safely miss " + safeMisses + " more " + lectureWord(safeMisses);
  }

  return "Don't miss any more lectures";
}

// Builds the HTML text for ONE subject card.
// Backticks (template string) let us write HTML over several lines and
// insert values with ${...}.
function buildSubjectCard(subject) {
  const total = subject.attended + subject.missed;
  const percentage = calculatePercentage(subject.attended, subject.missed);
  const status = getAttendanceStatus(subject.attended, subject.missed, subject.target);
  const info = STATUS_INFO[status];
  const message = getAdviceMessage(subject, status);

  // The name was typed by the user, so make it safe before putting it in HTML
  const safeName = escapeHTML(subject.name);

  // With no lectures yet, "0%" would look alarming, so show a dash
  const percentageText = status === "none" ? "–" : percentage + "%";

  // data-id remembers WHICH subject this card belongs to.
  // data-action says what each button should do (we use these in 5.5 and 5.6).
  return `
    <article class="card subject-card" data-id="${escapeHTML(subject.id)}">
      <div class="subject-card-header">
        <h3 class="subject-name">${safeName}</h3>
        <span class="badge badge-${info.color}">${info.label}</span>
      </div>

      <p class="subject-percentage">${percentageText}</p>

      <div class="progress" role="progressbar" aria-label="Attendance for ${safeName}"
           aria-valuenow="${percentage}" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-bar progress-${info.color}" style="width: ${percentage}%;"></div>
      </div>

      <p class="subject-details text-muted text-sm">
        Attended ${subject.attended} · Missed ${subject.missed} · Total ${total} · Target ${subject.target}%
      </p>

      <p class="subject-message message-${info.color}">${message}</p>

      <div class="subject-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="attend"
                aria-label="Mark ${safeName} attended">✓ Attended</button>
        <button type="button" class="btn btn-secondary btn-sm" data-action="miss"
                aria-label="Mark ${safeName} missed">✗ Missed</button>
        <button type="button" class="btn btn-secondary btn-sm" data-action="edit"
                aria-label="Edit ${safeName}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete"
                aria-label="Delete ${safeName}">Delete</button>
      </div>
    </article>
  `;
}

// Draws all the cards, or the "No subjects yet" box if there are none
function renderSubjects() {
  if (subjects.length === 0) {
    subjectList.innerHTML = "";
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;

  // .map() turns each subject into its card HTML (a list of texts),
  // .join("") glues that list into one long text.
  subjectList.innerHTML = subjects.map(buildSubjectCard).join("");
}

// Fills the three summary cards at the top
function renderSummary() {
  statTotalSubjects.textContent = subjects.length;

  // Show a dash until at least one lecture has been recorded
  const hasLectures = subjects.some(function (subject) {
    return subject.attended + subject.missed > 0;
  });
  statOverall.textContent = hasLectures
    ? calculateOverallPercentage(subjects) + "%"
    : "–";

  // Count subjects whose status is "danger" (below their own target)
  let belowTarget = 0;
  subjects.forEach(function (subject) {
    if (getAttendanceStatus(subject.attended, subject.missed, subject.target) === "danger") {
      belowTarget++;
    }
  });
  statBelowTarget.textContent = belowTarget;
}

// One function that refreshes everything. After ANY change to the
// subjects list, we call this, and the page always matches the data.
function renderPage() {
  renderSummary();
  renderSubjects();
}

// The red message box at the top of the page
function showPageAlert(message) {
  pageAlert.textContent = message;
  pageAlert.scrollIntoView({ behavior: "smooth", block: "center" });
}

function hidePageAlert() {
  pageAlert.textContent = "";   // empty = hidden (CSS from 5.3)
}


// ---------- 6. THE ADD-SUBJECT FORM ----------

// Reads ONE number field and checks it. Returns the number, or null if it
// is invalid (after showing a red message under the field).
//   min, max   → allowed range
//   emptyMeans → the number to use if the box is empty,
//                or null if the box MUST be filled in
function readWholeNumber(input, min, max, emptyMeans) {
  const text = input.value.trim();

  // The browser couldn't read what was typed as a number (e.g. just "e")
  if (input.validity.badInput) {
    showFieldError(input, "Please enter a valid number.");
    return null;
  }

  if (text === "") {
    if (emptyMeans === null) {
      showFieldError(input, "This field is required.");
      return null;
    }
    return emptyMeans;
  }

  const number = Number(text);

  if (!Number.isInteger(number)) {
    showFieldError(input, "Please enter a whole number (no decimals).");
    return null;
  }

  if (number < min || number > max) {
    showFieldError(input, "Enter a number from " + min + " to " + max + ".");
    return null;
  }

  return number;
}

// Checks all four fields. Shows EVERY problem at once (not just the first).
// Returns the cleaned values, or null if anything is wrong.
function validateSubjectForm() {
  clearFormErrors(subjectForm);    // start with a clean slate

  // --- Name ---
  let nameIsValid = true;
  const name = nameInput.value.trim();

  if (isEmpty(name)) {
    showFieldError(nameInput, "Please enter a subject name.");
    nameIsValid = false;
  } else if (name.length > MAX_NAME_LENGTH) {
    showFieldError(nameInput, "Subject name must be " + MAX_NAME_LENGTH + " characters or fewer.");
    nameIsValid = false;
  } else if (subjectNameExists(name)) {
    showFieldError(nameInput, "You already have a subject with this name.");
    nameIsValid = false;
  }

  // --- Numbers ---
  // The target must be filled in. An empty attended/missed box counts as 0.
  const target = readWholeNumber(targetInput, 1, 100, null);
  const attended = readWholeNumber(attendedInput, 0, MAX_LECTURES, 0);
  const missed = readWholeNumber(missedInput, 0, MAX_LECTURES, 0);

  // We compare with "=== null" (not "!target") because 0 is a valid
  // answer for attended/missed, and 0 counts as "falsy" in JavaScript.
  if (!nameIsValid || target === null || attended === null || missed === null) {
    // Move the cursor to the first field with a problem
    const firstBadField = subjectForm.querySelector(".input-error");
    if (firstBadField) {
      firstBadField.focus();
    }
    return null;
  }

  return { name: name, target: target, attended: attended, missed: missed };
}

// Runs when the form is submitted (clicking "+ Add Subject" OR pressing Enter)
subjectForm.addEventListener("submit", function (event) {
  event.preventDefault();      // stop the browser's default page refresh
  hidePageAlert();

  const data = validateSubjectForm();
  if (data === null) {
    return;                    // errors are already showing, so stop here
  }

  const newSubject = {
    id: generateId(),
    name: data.name,
    attended: data.attended,
    missed: data.missed,
    target: data.target
  };

  // [...subjects, newSubject] = a NEW list: all the old items plus the new one.
  // We try to save it FIRST and only use it if saving worked, so the page
  // never shows something that wasn't actually saved.
  const updatedSubjects = [...subjects, newSubject];

  if (!saveData(STORAGE_KEYS.subjects, updatedSubjects)) {
    showPageAlert("Could not save your data. Your browser may be blocking storage, or it may be full.");
    return;
  }

  subjects = updatedSubjects;
  renderPage();
  subjectForm.reset();         // puts the fields back to 75 / 0 / 0 (their HTML defaults)

  // On a phone the list is far below the form, so scroll the new card into view
  const newCard = subjectList.querySelector('[data-id="' + newSubject.id + '"]');
  if (newCard) {
    newCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});

// Typing in a field removes its red error straight away
subjectForm.querySelectorAll(".form-control").forEach(function (input) {
  input.addEventListener("input", function () {
    clearFieldError(input);
  });
});

// ---------- 7. CARD BUTTONS: ATTENDED AND MISSED ----------

// Saves a new list of subjects. ONLY if saving worked does it become the
// current list and redraw the page. Returns true on success, false on failure.
// Edit and Delete (5.6) will use this too.
function commitSubjects(updatedSubjects) {
  if (!saveData(STORAGE_KEYS.subjects, updatedSubjects)) {
    showPageAlert("Could not save your data. Your browser may be blocking storage, or it may be full.");
    return false;
  }

  subjects = updatedSubjects;
  renderPage();
  return true;
}

// renderPage() rebuilds every card, so the button you just pressed is
// replaced by a new identical one. A keyboard user would lose their place
// (the next Tab would start from the top of the page). This puts the
// cursor back on the new button.
function focusCardButton(subjectId, action) {
  const card = subjectList.querySelector('[data-id="' + subjectId + '"]');

  if (card) {
    const button = card.querySelector('[data-action="' + action + '"]');
    if (button) {
      button.focus();
    }
  }
}

// Adds ONE lecture to a subject.
//   subjectId → which subject
//   action    → "attend" (attended + 1) or "miss" (missed + 1)
function recordLecture(subjectId, action) {
  hidePageAlert();                       // clear any old error message

  // .find() returns the first subject that matches, or undefined if none does
  const subject = subjects.find(function (item) {
    return item.id === subjectId;
  });

  if (!subject) {
    return;                              // should not happen, but never crash
  }

  const isAttend = action === "attend";

  // Same upper limit as the add form, so the data stays consistent
  const currentCount = isAttend ? subject.attended : subject.missed;
  if (currentCount >= MAX_LECTURES) {
    const label = isAttend ? "attended" : "missed";
    showPageAlert(subject.name + " has reached the limit of " + MAX_LECTURES + " " + label + " lectures.");
    return;
  }

  // Build a NEW list. Every subject is copied unchanged, except the one
  // we are updating. { ...item, attended: 19 } means "a copy of item,
  // but with attended replaced by 19".
  const updatedSubjects = subjects.map(function (item) {
    if (item.id !== subjectId) {
      return item;
    }

    return {
      ...item,
      attended: isAttend ? item.attended + 1 : item.attended,
      missed: isAttend ? item.missed : item.missed + 1
    };
  });

  // Save first. Only if it worked is the page redrawn.
  if (commitSubjects(updatedSubjects)) {
    focusCardButton(subjectId, action);
  }
}

// ONE listener for every button on every card (event delegation)
subjectList.addEventListener("click", function (event) {
  // .closest() looks at the clicked element, then its parents, and returns
  // the first one matching the selector. null means "not a card button".
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const card = button.closest(".subject-card");
  if (!card) {
    return;
  }

  // data-id="t1" is read in JavaScript as card.dataset.id
  const subjectId = card.dataset.id;
  const action = button.dataset.action;

  if (action === "attend" || action === "miss") {
    recordLecture(subjectId, action);
  }

    if (action === "edit") {
    openEditDialog(subjectId);
  }

  if (action === "delete") {
    openDeleteDialog(subjectId);
  }
});

// ---------- 8. EDIT SUBJECT (POP-UP WINDOW) ----------

// Find the pop-up and its parts ONCE (ids from attendance.html)
const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editAlert = document.getElementById("edit-alert");
const editNameInput = document.getElementById("edit-name");
const editTargetInput = document.getElementById("edit-target");
const editAttendedInput = document.getElementById("edit-attended");
const editMissedInput = document.getElementById("edit-missed");
const editCancelButton = document.getElementById("edit-cancel");

// Which subject is open in the pop-up? null means none.
let editingId = null;

// Opens the pop-up filled with one subject's current values
function openEditDialog(subjectId) {
  const subject = subjects.find(function (item) {
    return item.id === subjectId;
  });

  if (!subject) {
    return;
  }

  // Start clean: no old errors from a previous time the pop-up was open
  hidePageAlert();
  clearFormErrors(editForm);
  editAlert.textContent = "";

  editingId = subject.id;

  // Setting .value is always safe, even if the name contains quotes or
  // < > symbols, because the text is NOT treated as HTML here.
  editNameInput.value = subject.name;
  editTargetInput.value = subject.target;
  editAttendedInput.value = subject.attended;
  editMissedInput.value = subject.missed;

  editDialog.showModal();
}

// Checks the four fields. Shows EVERY problem at once.
// Returns the cleaned values, or null if anything is wrong.
function validateEditForm() {
  clearFormErrors(editForm);

  // --- Name ---
  let nameIsValid = true;
  const name = editNameInput.value.trim();

  if (isEmpty(name)) {
    showFieldError(editNameInput, "Please enter a subject name.");
    nameIsValid = false;
  } else if (name.length > MAX_NAME_LENGTH) {
    showFieldError(editNameInput, "Subject name must be " + MAX_NAME_LENGTH + " characters or fewer.");
    nameIsValid = false;
  } else if (subjectNameExists(name, editingId)) {
    // The second argument (editingId) means: ignore the subject we are
    // editing, so it does not clash with ITSELF.
    showFieldError(editNameInput, "You already have a subject with this name.");
    nameIsValid = false;
  }

  // --- Numbers ---
  // Unlike the add form, EVERY number is required here. These boxes were
  // filled in for you, so an emptied box is more likely a slip than a
  // wish for 0, and silently saving 0 could wipe a real count.
  const target = readWholeNumber(editTargetInput, 1, 100, null);
  const attended = readWholeNumber(editAttendedInput, 0, MAX_LECTURES, null);
  const missed = readWholeNumber(editMissedInput, 0, MAX_LECTURES, null);

  if (!nameIsValid || target === null || attended === null || missed === null) {
    const firstBadField = editForm.querySelector(".input-error");
    if (firstBadField) {
      firstBadField.focus();
    }
    return null;
  }

  return { name: name, target: target, attended: attended, missed: missed };
}

// Runs when "Save Changes" is clicked (or Enter is pressed in a field)
editForm.addEventListener("submit", function (event) {
  event.preventDefault();
  editAlert.textContent = "";

  if (editingId === null) {
    return;
  }

  const data = validateEditForm();
  if (data === null) {
    return;                    // errors are already showing
  }

  // Remember the id now: editingId is reset when the pop-up closes
  const savedId = editingId;

  // A NEW list: every subject copied unchanged, except the edited one.
  const updatedSubjects = subjects.map(function (item) {
    if (item.id !== savedId) {
      return item;
    }

    return {
      ...item,
      name: data.name,
      target: data.target,
      attended: data.attended,
      missed: data.missed
    };
  });

  // Save FIRST. On failure, show the error INSIDE the pop-up (the page
  // alert would be hidden behind it) and leave everything as it was.
  if (!saveData(STORAGE_KEYS.subjects, updatedSubjects)) {
    editAlert.textContent = "Could not save your changes. Your browser may be blocking storage, or it may be full.";
    return;
  }

  subjects = updatedSubjects;
  renderPage();
  editDialog.close();

  // The card was rebuilt, so put the keyboard cursor back on its Edit button
  focusCardButton(savedId, "edit");
});

// "Cancel" closes the pop-up and discards what was typed
editCancelButton.addEventListener("click", function () {
  editDialog.close();
});

// This runs every time the pop-up closes, however it closed:
// Save, Cancel or the Esc key.
editDialog.addEventListener("close", function () {
  editingId = null;
});

// Typing in a field removes its red error straight away
editForm.querySelectorAll(".form-control").forEach(function (input) {
  input.addEventListener("input", function () {
    clearFieldError(input);
  });
});

// ---------- 9. DELETE SUBJECT (CONFIRMATION POP-UP) ----------

// Find the pop-up and its parts ONCE (ids from attendance.html)
const deleteDialog = document.getElementById("delete-dialog");
const deleteText = document.getElementById("delete-dialog-text");
const deleteAlert = document.getElementById("delete-alert");
const deleteCancelButton = document.getElementById("delete-cancel");
const deleteConfirmButton = document.getElementById("delete-confirm");

// Which subject is waiting to be deleted? null means none.
let deletingId = null;

// Opens the pop-up and asks "are you sure?"
function openDeleteDialog(subjectId) {
  const subject = subjects.find(function (item) {
    return item.id === subjectId;
  });

  if (!subject) {
    return;
  }

  hidePageAlert();
  deleteAlert.textContent = "";

  deletingId = subject.id;

  // textContent never treats text as HTML, so a name like <b>x</b> is
  // shown literally and escapeHTML() isn't needed here.
  deleteText.textContent = "Delete \"" + subject.name +
    "\"? Its attendance records will be removed. This can't be undone.";

  deleteDialog.showModal();
}

// Runs when "Yes, Delete" is clicked
deleteConfirmButton.addEventListener("click", function () {
  if (deletingId === null) {
    return;
  }

  const removedId = deletingId;

  // Where was it in the list? We need this to decide where the keyboard
  // cursor goes afterwards.
  const removedIndex = subjects.findIndex(function (item) {
    return item.id === removedId;
  });

  // .filter() keeps every subject for which the function returns true.
  // So this is "everyone EXCEPT the deleted one", as a NEW list.
  const updatedSubjects = subjects.filter(function (item) {
    return item.id !== removedId;
  });

  // Save FIRST. On failure, show the error INSIDE the pop-up and leave
  // the subject in place.
  if (!saveData(STORAGE_KEYS.subjects, updatedSubjects)) {
    deleteAlert.textContent = "Could not delete this subject. Your browser may be blocking storage, or it may be full.";
    return;
  }

  subjects = updatedSubjects;
  renderPage();
  deleteDialog.close();

  // The card we clicked no longer exists, so the keyboard cursor would be
  // lost. Move it to the Delete button of the card that took its place
  // (or the last card if we deleted the last one). If no cards are left,
  // move it to the "Add a Subject" name field.
  const remainingCards = subjectList.querySelectorAll(".subject-card");

  if (remainingCards.length > 0) {
    const nextCard = remainingCards[Math.min(removedIndex, remainingCards.length - 1)];
    nextCard.querySelector('[data-action="delete"]').focus();
  } else {
    nameInput.focus();
  }
});

// "Cancel" closes the pop-up and deletes nothing
deleteCancelButton.addEventListener("click", function () {
  deleteDialog.close();
});

// Runs on EVERY way of closing: Yes, Cancel or the Esc key
deleteDialog.addEventListener("close", function () {
  deletingId = null;
});


// ---------- 10. START-UP ----------
// Runs once when the page opens: draw whatever was saved earlier.
renderPage();