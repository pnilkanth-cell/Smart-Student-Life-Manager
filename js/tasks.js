// ==========================================================
// tasks.js — Assignment & Task Manager page
//
// Needs these scripts loaded BEFORE it (see the bottom of tasks.html):
//   storage.js, utils.js, common.js, task-logic.js
//
// The rules and calculations live in task-logic.js. This file only
// connects them to the page: the form, the tabs, the filters and the
// lists.
//
// Sections:
//    1. Page elements
//    2. Current state
//    3. Setting up the dropdowns and subject suggestions
//    4. Showing things on the page
//    5. The add-task form
//    6. Tabs and filters
//    7. Row controls: tick, edit and delete
//    8. Edit task (pop-up window)
//    9. Delete task (confirmation pop-up)
//   10. Start-up
// ==========================================================


// ---------- 1. PAGE ELEMENTS ----------
// Find each element ONCE and keep it in a variable.
// These ids must match tasks.html exactly (we checked them in 7.2).
const pageAlert = document.getElementById("page-alert");

const statPending = document.getElementById("stat-pending");
const statCompleted = document.getElementById("stat-completed");
const statCompletion = document.getElementById("stat-completion");
const statOverdue = document.getElementById("stat-overdue");
const statDueSoon = document.getElementById("stat-due-soon");
const statDueSoonNote = document.getElementById("stat-due-soon-note");

const taskForm = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const typeSelect = document.getElementById("task-type");
const subjectInput = document.getElementById("task-subject");
const subjectSuggestions = document.getElementById("subject-suggestions");
const deadlineInput = document.getElementById("task-deadline");
const prioritySelect = document.getElementById("task-priority");

const upcomingList = document.getElementById("upcoming-list");
const upcomingEmpty = document.getElementById("upcoming-empty");

const viewTabs = document.getElementById("view-tabs");
const typeFilter = document.getElementById("type-filter");
const priorityFilter = document.getElementById("priority-filter");
const resultsSummary = document.getElementById("results-summary");
const emptyState = document.getElementById("empty-state");
const emptyStateText = document.getElementById("empty-state-text");
const taskList = document.getElementById("task-list");

const UPCOMING_LIMIT = 5;               // how many rows the Upcoming panel shows
const EARLIEST_DEADLINE_YEAR = 2000;    // the same rule as isValidDateString


// ---------- 2. CURRENT STATE ----------
// "tasks" is the ONE list the whole page works with. It is loaded from
// LocalStorage when the page opens (damaged items are skipped by
// loadTasks), and every change is saved back with saveData().
let tasks = loadTasks();

// What the list is currently showing. The summary cards and the Upcoming
// panel ignore these: they always cover ALL tasks.
let selectedView = "all";         // "all", "pending", "completed" or "overdue"
let selectedType = "all";         // "all" or a type key
let selectedPriority = "all";     // "all" or a priority key


// ---------- 3. SETTING UP THE DROPDOWNS AND SUBJECT SUGGESTIONS ----------

// Fills the form's dropdowns AND the two filters from TASK_TYPES and
// TASK_PRIORITIES (task-logic.js), so each list exists in ONE place only.
// new Option(text, value) creates an <option>. The text is never read as
// HTML, so no escaping is needed. An option can only live in one dropdown,
// so we create two each time.
function fillDropdowns() {
  TASK_TYPES.forEach(function (type) {
    const label = type.icon + " " + type.label;

    typeSelect.add(new Option(label, type.key));
    typeFilter.add(new Option(label, type.key));
  });

  TASK_PRIORITIES.forEach(function (priority) {
    prioritySelect.add(new Option(priority.label, priority.key));
    priorityFilter.add(new Option(priority.label, priority.key));
  });

  prioritySelect.value = "medium";
}

// Rebuilds the suggestion list under the Subject box from your Attendance
// subjects plus the subjects already used on tasks. The subject is still
// saved as plain TEXT, so a suggestion is just a typing shortcut.
function refreshSubjectSuggestions() {
  subjectSuggestions.innerHTML = "";

  buildSubjectSuggestions(loadSubjectNames(), tasks).forEach(function (name) {
    // option.value is set as plain text, never read as HTML
    const option = document.createElement("option");
    option.value = name;
    subjectSuggestions.appendChild(option);
  });
}


// ---------- 4. SHOWING THINGS ON THE PAGE ----------
// Every drawing function takes "today" as an argument. renderPage()
// reads the date ONCE and passes it down, so one redraw can never mix two
// different days (for example, if midnight passes while it is drawing).

// "1 task" but "2 tasks"
function taskWord(count) {
  return count === 1 ? "task" : "tasks";
}

// Fills the four summary cards
function renderSummary(today) {
  const counts = calculateTaskCounts(tasks, today);

  statPending.textContent = counts.pending;
  statCompleted.textContent = counts.completed;
  statCompletion.textContent = counts.total === 0
    ? "No tasks yet"
    : counts.completionRate + "% of all tasks";

  statOverdue.textContent = counts.overdue;
  // Turn the Overdue number red whenever it is above 0
  statOverdue.classList.toggle("stat-value-danger", counts.overdue > 0);

  statDueSoon.textContent = counts.dueSoon;
}

// Builds the HTML text for ONE row of the Upcoming panel
function buildUpcomingItem(task, today) {
  const status = getTaskStatus(task, today);
  const info = TASK_STATUS_INFO[status];

  // The title and subject were typed by the user, so make them safe
  // before putting them in HTML
  const details = task.subject !== ""
    ? escapeHTML(task.subject) + " · " + formatDate(task.deadline)
    : formatDate(task.deadline);

  return `
    <li class="upcoming-item">
      <div class="upcoming-info">
        <p class="upcoming-title">${escapeHTML(task.title)}</p>
        <p class="upcoming-meta">${details}</p>
      </div>
      <span class="badge badge-${info.color}">${describeDeadline(task, today)}</span>
    </li>
  `;
}

// Draws the Upcoming panel: your next few pending tasks due today or later
function renderUpcoming(today) {
  const upcoming = getUpcomingTasks(tasks, UPCOMING_LIMIT, today);

  if (upcoming.length === 0) {
    upcomingList.innerHTML = "";
    upcomingEmpty.hidden = false;
    return;
  }

  upcomingEmpty.hidden = true;

  // NOT ".map(buildUpcomingItem)": .map() passes the position number as
  // the SECOND argument, and that would arrive as "today". The small
  // wrapper function passes the right value.
  upcomingList.innerHTML = upcoming.map(function (task) {
    return buildUpcomingItem(task, today);
  }).join("");
}

// Builds the HTML text for ONE task row.
// Backticks (template strings) let us write HTML over several lines
// and insert values with ${...}.
function buildTaskItem(task, today) {
  const status = getTaskStatus(task, today);       // "overdue", "today", ...
  const statusInfo = TASK_STATUS_INFO[status];     // its colour word and label
  const priority = getPriority(task.priority);
  const type = getTaskType(task.type);

  const safeTitle = escapeHTML(task.title);

  // The line under the title, e.g. "📘 Assignment · Physics · Due 4 Dec 2026".
  // The subject is only included when there is one.
  const metaParts = [type.icon + " " + type.label];
  if (task.subject !== "") {
    metaParts.push(escapeHTML(task.subject));
  }
  metaParts.push("Due " + formatDate(task.deadline));
  const meta = metaParts.join(" · ");

  const checkLabel = task.completed
    ? "Mark " + safeTitle + " as not completed"
    : "Mark " + safeTitle + " as completed";

  // The row's class is "task-" + status, and three other classes are built
  // from the same colour word (see 7.3):
  //   task-overdue, deadline-danger, badge-danger
  // data-id remembers WHICH task this row belongs to, and data-action says
  // what each control does (we use them in 7.5).
  return `
    <li class="task-item task-${status}" data-id="${escapeHTML(task.id)}">
      <input type="checkbox" class="task-check" data-action="toggle"${task.completed ? " checked" : ""}
             aria-label="${checkLabel}">
      <div class="task-info">
        <p class="task-title">${safeTitle}</p>
        <p class="task-meta">${meta}</p>
        <p class="task-deadline deadline-${statusInfo.color}">${describeDeadline(task, today)}</p>
      </div>
      <div class="task-badges">
        <span class="badge badge-${priority.color}">${priority.label} priority</span>
        <span class="badge badge-${statusInfo.color}">${statusInfo.label}</span>
      </div>
      <div class="task-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="edit"
                aria-label="Edit ${safeTitle}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete"
                aria-label="Delete ${safeTitle}">Delete</button>
      </div>
    </li>
  `;
}

// The text shown when the list is empty. It depends on WHY it is empty.
function getEmptyMessage() {
  if (tasks.length === 0) {
    return "Add your first task using the form above.";
  }

  // The type or priority filter is on: we can't say more than this
  if (selectedType !== "all" || selectedPriority !== "all") {
    return "No tasks match the selected filters.";
  }

  if (selectedView === "pending") {
    return "No pending tasks. You're all caught up!";
  }
  if (selectedView === "completed") {
    return "No completed tasks yet.";
  }
  if (selectedView === "overdue") {
    return "No overdue tasks. Nice work!";
  }

  return "No tasks found.";
}

// Draws the main list: tasks that pass the tab AND both filters,
// pending first (earliest deadline first), then completed
function renderTasks(today) {
  const visible = sortTasks(
    filterTasks(tasks, selectedView, selectedType, selectedPriority, today)
  );
  const count = visible.length;
  const total = tasks.length;

  // "Showing 3 tasks", or "Showing 3 of 9 tasks" when a filter hides some
  resultsSummary.textContent = count === total
    ? "Showing " + count + " " + taskWord(count)
    : "Showing " + count + " of " + total + " " + taskWord(total);

  if (count === 0) {
    taskList.innerHTML = "";
    emptyStateText.textContent = getEmptyMessage();
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;

  // One card holding one row per task (the structure we styled in 7.3)
  taskList.innerHTML = '<ul class="card task-items">' +
    visible.map(function (task) {
      return buildTaskItem(task, today);
    }).join("") +
    "</ul>";
}

// One function that refreshes everything. After ANY change to the tasks
// or to the tab/filters, we call this, and the page always matches the data.
function renderPage() {
  const today = getTodayString();

  renderSummary(today);
  renderUpcoming(today);
  renderTasks(today);
}

// The red message box at the top of the page
function showPageAlert(message) {
  pageAlert.textContent = message;
  pageAlert.scrollIntoView({ behavior: "smooth", block: "center" });
}

function hidePageAlert() {
  pageAlert.textContent = "";   // empty = hidden (CSS from 5.3)
}


// ---------- 5. THE ADD-TASK FORM ----------

// Checks the five fields of ANY task form: the add form or the edit
// pop-up. Shows EVERY problem at once (not just the first).
//   form   → the <form> (its old errors are cleared first)
//   fields → the five input elements: { title, type, subject, deadline, priority }
// Returns the cleaned values, or null if anything is wrong.
function validateTaskFields(form, fields) {
  clearFormErrors(form);    // start with a clean slate

  // --- Title ---
  let titleIsValid = true;
  const title = fields.title.value.trim();

  if (isEmpty(title)) {
    showFieldError(fields.title, "Please enter a task title.");
    titleIsValid = false;
  } else if (title.length > MAX_TASK_TITLE_LENGTH) {
    showFieldError(fields.title, "Title must be " + MAX_TASK_TITLE_LENGTH + " characters or fewer.");
    titleIsValid = false;
  }

  // --- Type ---
  const type = fields.type.value;
  const typeIsValid = isValidTypeKey(type);

  if (!typeIsValid) {
    showFieldError(fields.type, "Please choose a type.");
  }

  // --- Subject (optional: an empty box is fine) ---
  let subjectIsValid = true;
  const subject = fields.subject.value.trim();

  if (subject.length > MAX_TASK_SUBJECT_LENGTH) {
    showFieldError(fields.subject, "Subject must be " + MAX_TASK_SUBJECT_LENGTH + " characters or fewer.");
    subjectIsValid = false;
  }

  // --- Deadline ---
  // Past dates are allowed on purpose. A half-typed or impossible date
  // reads as "" in a date box, so it gets the first message below.
  let deadlineIsValid = true;
  const deadline = fields.deadline.value;

  if (deadline === "") {
    showFieldError(fields.deadline, "Please choose a deadline.");
    deadlineIsValid = false;
  } else if (!isValidDeadline(deadline)) {
    showFieldError(fields.deadline,
      "Please enter a valid date between " + EARLIEST_DEADLINE_YEAR + " and " + MAX_DEADLINE_YEAR + ".");
    deadlineIsValid = false;
  }

  // --- Priority ---
  const priority = fields.priority.value;
  const priorityIsValid = isValidPriorityKey(priority);

  if (!priorityIsValid) {
    showFieldError(fields.priority, "Please choose a priority.");
  }

  if (!titleIsValid || !typeIsValid || !subjectIsValid || !deadlineIsValid || !priorityIsValid) {
    // Move the cursor to the first field with a problem
    const firstBadField = form.querySelector(".input-error");
    if (firstBadField) {
      firstBadField.focus();
    }
    return null;
  }

  return { title: title, type: type, subject: subject, deadline: deadline, priority: priority };
}

// The add form's check: the same function, with the add form's five fields.
// The submit listener below still calls validateTaskForm(), unchanged.
function validateTaskForm() {
  return validateTaskFields(taskForm, {
    title: titleInput,
    type: typeSelect,
    subject: subjectInput,
    deadline: deadlineInput,
    priority: prioritySelect
  });
}

// Runs when the form is submitted (clicking "+ Add Task" OR pressing Enter)
taskForm.addEventListener("submit", function (event) {
  event.preventDefault();      // stop the browser's default page refresh
  hidePageAlert();

  const data = validateTaskForm();
  if (data === null) {
    return;                    // errors are already showing, so stop here
  }

  // A new task is always PENDING. isValidTask() requires completedAt to be
  // null for a pending task: a task that breaks this rule would be saved
  // but silently dropped the next time the page loads.
  const newTask = {
    id: generateId(),
    title: data.title,
    type: data.type,
    subject: data.subject,
    deadline: data.deadline,
    priority: data.priority,
    completed: false,
    completedAt: null,
    createdAt: Date.now()      // a whole number of milliseconds, used for ordering
  };

  // [...tasks, newTask] = a NEW list: all the old items plus the new one.
  // We try to save it FIRST and only use it if saving worked, so the page
  // never shows something that wasn't actually saved.
  const updatedTasks = [...tasks, newTask];

  if (!saveData(STORAGE_KEYS.tasks, updatedTasks)) {
    showPageAlert("Could not save your data. Your browser may be blocking storage, or it may be full.");
    return;
  }

  tasks = updatedTasks;

  // Make sure the new task is VISIBLE: if the current tab or filters would
  // hide it, switch them all back to "All". (The same filter function
  // that draws the list answers the question.)
  if (filterTasks([newTask], selectedView, selectedType, selectedPriority, getTodayString()).length === 0) {
    resetFilters();
  }

  refreshSubjectSuggestions();   // a new subject becomes a suggestion
  renderPage();

  // Clear what was typed. We do NOT use taskForm.reset(): it would put
  // Priority back on its FIRST option (High), not Medium. Type and Deadline
  // stay, so several tasks for one day are quick to enter.
  titleInput.value = "";
  subjectInput.value = "";
  prioritySelect.value = "medium";

  // On a phone the list is far below the form, so scroll the new row into view
  const newRow = taskList.querySelector('[data-id="' + newTask.id + '"]');
  if (newRow) {
    newRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});

// Typing in (or changing) a field removes its red error straight away
taskForm.querySelectorAll(".form-control").forEach(function (input) {
  input.addEventListener("input", function () {
    clearFieldError(input);
  });
});


// ---------- 6. TABS AND FILTERS ----------

// Moves the white "active" pill to one tab, and tells screen readers
// which tab is pressed
function setActiveTab(view) {
  viewTabs.querySelectorAll("[data-view]").forEach(function (tab) {
    const isActive = tab.dataset.view === view;

    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

// Back to "All tasks, all types, all priorities"
function resetFilters() {
  selectedView = "all";
  selectedType = "all";
  selectedPriority = "all";

  typeFilter.value = "all";
  priorityFilter.value = "all";
  setActiveTab("all");
}

// ONE listener for all four tabs (event delegation, as in Attendance 5.5).
// closest() looks at the clicked element, then its parents, and returns
// the first one with a data-view attribute.
viewTabs.addEventListener("click", function (event) {
  const tab = event.target.closest("[data-view]");
  if (!tab) {
    return;
  }

  selectedView = tab.dataset.view;
  setActiveTab(selectedView);
  renderPage();
});

typeFilter.addEventListener("change", function () {
  const value = typeFilter.value;

  selectedType = (value === "all" || isValidTypeKey(value)) ? value : "all";
  renderPage();
});

priorityFilter.addEventListener("change", function () {
  const value = priorityFilter.value;

  selectedPriority = (value === "all" || isValidPriorityKey(value)) ? value : "all";
  renderPage();
});


// ---------- 7. ROW CONTROLS: TICK, EDIT AND DELETE ----------

// The task with this id, or undefined if there is none
function findTask(taskId) {
  return tasks.find(function (item) {
    return item.id === taskId;
  });
}

// The rows currently on screen, as a list
function getRows() {
  return Array.from(taskList.querySelectorAll(".task-item"));
}

// The row for one task, or undefined if it is not on screen right now
// (a tab or filter may be hiding it). We compare data-id by hand instead
// of building a selector, so an unusual id can never break the search.
function findRow(taskId) {
  return getRows().find(function (row) {
    return row.dataset.id === taskId;
  });
}

// Where a task's row is on screen: 0 for the first row, -1 if not shown
function getRowIndex(taskId) {
  return getRows().findIndex(function (row) {
    return row.dataset.id === taskId;
  });
}

// renderPage() rebuilds every row, so the control you just used is
// replaced by a new identical one. A keyboard user would lose their place.
// This puts the cursor back on the new control. Returns false if that
// task's row is not on screen.
function focusRowControl(taskId, action) {
  const row = findRow(taskId);

  if (!row) {
    return false;
  }

  const control = row.querySelector('[data-action="' + action + '"]');
  if (!control) {
    return false;
  }

  control.focus();
  return true;
}

// For when a row has left the screen (completed under the Pending tab,
// or deleted). Moves the cursor to the row that took its place, or to the
// last row if it was the last one. If NO rows are left, the cursor goes
// to the active tab, or to the add form if there are no tasks at all.
//   rowIndex → where the row used to be (from getRowIndex, before the redraw)
//   action   → which control to focus on the neighbouring row
function focusNearRow(rowIndex, action) {
  const rows = getRows();

  if (rows.length > 0) {
    const neighbour = rows[Math.min(Math.max(rowIndex, 0), rows.length - 1)];
    neighbour.querySelector('[data-action="' + action + '"]').focus();
    return;
  }

  if (tasks.length === 0) {
    titleInput.focus();
    return;
  }

  const activeTab = viewTabs.querySelector(".filter-tab.active");
  if (activeTab) {
    activeTab.focus();
  }
}

// Ticks a task (completes it) or unticks it (reopens it)
function toggleTask(taskId) {
  const task = findTask(taskId);

  if (!task) {
    return;
  }

  const nowCompleted = !task.completed;
  const rowIndex = getRowIndex(taskId);     // remember it BEFORE the redraw

  // A NEW list: every task copied unchanged, except this one.
  // { ...item, completed: true } means "a copy of item with these fields
  // replaced". completedAt must match completed (see isValidTask in 7.1):
  // a number when completed, null when pending.
  const updatedTasks = tasks.map(function (item) {
    if (item.id !== taskId) {
      return item;
    }

    return {
      ...item,
      completed: nowCompleted,
      completedAt: nowCompleted ? Date.now() : null
    };
  });

  // Save FIRST. If it fails, the checkbox on screen has already flipped,
  // so we redraw from the (unchanged) data to put it back.
  if (!saveData(STORAGE_KEYS.tasks, updatedTasks)) {
    renderPage();
    focusRowControl(taskId, "toggle");
    showPageAlert("Could not save your change. Your browser may be blocking storage, or it may be full.");
    return;
  }

  tasks = updatedTasks;
  renderPage();

  // The row moved (to the completed group, or back to pending), or left
  // the screen if a tab hides it. Put the cursor where the user expects it.
  if (!focusRowControl(taskId, "toggle")) {
    focusNearRow(rowIndex, "toggle");
  }
}

// ONE listener for every control on every row (event delegation, as in
// Attendance 5.5). Rows are destroyed and rebuilt on every redraw, so the
// listener lives on the permanent parent, taskList. A click on the
// checkbox (with the mouse, or Space on the keyboard) arrives here too.
taskList.addEventListener("click", function (event) {
  // closest() looks at the clicked element, then its parents, and returns
  // the first one with a data-action attribute
  const control = event.target.closest("[data-action]");
  if (!control) {
    return;
  }

  const row = control.closest(".task-item");
  if (!row) {
    return;
  }

  const taskId = row.dataset.id;          // from data-id="..." on the row
  const action = control.dataset.action;  // from data-action="..." on the control

  hidePageAlert();

  if (action === "toggle") {
    toggleTask(taskId);
  }

  if (action === "edit") {
    openEditDialog(taskId);
  }

  if (action === "delete") {
    openDeleteDialog(taskId);
  }
});


// ---------- 8. EDIT TASK (POP-UP WINDOW) ----------

// Find the pop-up and its parts ONCE (ids from tasks.html)
const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editAlert = document.getElementById("edit-alert");
const editTitleInput = document.getElementById("edit-title");
const editTypeSelect = document.getElementById("edit-type");
const editSubjectInput = document.getElementById("edit-subject");
const editDeadlineInput = document.getElementById("edit-deadline");
const editPrioritySelect = document.getElementById("edit-priority");
const editCancelButton = document.getElementById("edit-cancel");

// Which task is open in the pop-up? null means none.
let editingId = null;

// Fill the pop-up's two dropdowns from the same lists as everywhere else
TASK_TYPES.forEach(function (type) {
  editTypeSelect.add(new Option(type.icon + " " + type.label, type.key));
});

TASK_PRIORITIES.forEach(function (priority) {
  editPrioritySelect.add(new Option(priority.label, priority.key));
});

// Opens the pop-up filled with one task's current values
function openEditDialog(taskId) {
  const task = findTask(taskId);

  if (!task) {
    return;
  }

  // Start clean: no old errors from a previous time the pop-up was open
  clearFormErrors(editForm);
  editAlert.textContent = "";

  editingId = task.id;

  // Setting .value is always safe, even if the title contains quotes or
  // < > symbols, because the text is NOT treated as HTML here.
  editTitleInput.value = task.title;
  editTypeSelect.value = task.type;
  editSubjectInput.value = task.subject;
  editDeadlineInput.value = task.deadline;
  editPrioritySelect.value = task.priority;

  editDialog.showModal();
}

// Runs when "Save Changes" is clicked (or Enter is pressed in a field)
editForm.addEventListener("submit", function (event) {
  event.preventDefault();
  editAlert.textContent = "";

  if (editingId === null) {
    return;
  }

  // The SAME checking function as the add form, with the pop-up's fields
  const data = validateTaskFields(editForm, {
    title: editTitleInput,
    type: editTypeSelect,
    subject: editSubjectInput,
    deadline: editDeadlineInput,
    priority: editPrioritySelect
  });

  if (data === null) {
    return;                    // errors are already showing
  }

  // Remember the id now: editingId is reset when the pop-up closes
  const savedId = editingId;
  let editedTask = null;

  // A NEW list: every task copied unchanged, except the edited one.
  // id, completed, completedAt and createdAt are NOT replaced, so they
  // carry over. Editing never completes or reopens a task.
  const updatedTasks = tasks.map(function (item) {
    if (item.id !== savedId) {
      return item;
    }

    editedTask = {
      ...item,
      title: data.title,
      type: data.type,
      subject: data.subject,
      deadline: data.deadline,
      priority: data.priority
    };

    return editedTask;
  });

  // The task is gone (it cannot happen in normal use): nothing to save
  if (editedTask === null) {
    editDialog.close();
    return;
  }

  // Save FIRST. On failure, show the error INSIDE the pop-up and leave
  // everything as it was.
  if (!saveData(STORAGE_KEYS.tasks, updatedTasks)) {
    editAlert.textContent = "Could not save your changes. Your browser may be blocking storage, or it may be full.";
    return;
  }

  tasks = updatedTasks;

  // FOLLOW THE TASK so it never vanishes from view: if the current tab
  // or filters would now hide it, switch them all back to "All".
  // (The same filter function that draws the list answers the question.)
  if (filterTasks([editedTask], selectedView, selectedType, selectedPriority, getTodayString()).length === 0) {
    resetFilters();
  }

  refreshSubjectSuggestions();   // a changed subject updates the suggestions
  renderPage();
  editDialog.close();

  // The row was rebuilt, so put the keyboard cursor back on its Edit button
  focusRowControl(savedId, "edit");
});

// "Cancel" closes the pop-up and discards what was typed
editCancelButton.addEventListener("click", function () {
  editDialog.close();
});

// Runs on EVERY way of closing: Save, Cancel or the Esc key
editDialog.addEventListener("close", function () {
  editingId = null;
});

// Typing in (or changing) a field removes its red error straight away
editForm.querySelectorAll(".form-control").forEach(function (input) {
  input.addEventListener("input", function () {
    clearFieldError(input);
  });
});


// ---------- 9. DELETE TASK (CONFIRMATION POP-UP) ----------

// Find the pop-up and its parts ONCE (ids from tasks.html)
const deleteDialog = document.getElementById("delete-dialog");
const deleteText = document.getElementById("delete-dialog-text");
const deleteAlert = document.getElementById("delete-alert");
const deleteCancelButton = document.getElementById("delete-cancel");
const deleteConfirmButton = document.getElementById("delete-confirm");

// Which task is waiting to be deleted? null means none.
let deletingId = null;

// Opens the pop-up and asks "are you sure?"
function openDeleteDialog(taskId) {
  const task = findTask(taskId);

  if (!task) {
    return;
  }

  deleteAlert.textContent = "";
  deletingId = task.id;

  // textContent never treats text as HTML, so a title like <b>x</b> is
  // shown literally and escapeHTML() isn't needed here.
  deleteText.textContent = "Delete \"" + task.title + "\" (due " +
    formatDate(task.deadline) + ")? This can't be undone.";

  deleteDialog.showModal();
}

// Runs when "Yes, Delete" is clicked
deleteConfirmButton.addEventListener("click", function () {
  if (deletingId === null) {
    return;
  }

  const removedId = deletingId;
  const rowIndex = getRowIndex(removedId);   // remember it BEFORE the redraw

  // .filter() keeps every task for which the function returns true.
  // So this is "everything EXCEPT the deleted one", as a NEW list.
  const updatedTasks = tasks.filter(function (item) {
    return item.id !== removedId;
  });

  // Save FIRST. On failure, show the error INSIDE the pop-up and leave
  // the task in place.
  if (!saveData(STORAGE_KEYS.tasks, updatedTasks)) {
    deleteAlert.textContent = "Could not delete this task. Your browser may be blocking storage, or it may be full.";
    return;
  }

  tasks = updatedTasks;
  refreshSubjectSuggestions();   // its subject may no longer be used anywhere
  renderPage();                  // the tab and filters stay exactly as they were
  deleteDialog.close();

  // The row we clicked no longer exists, so the keyboard cursor would be
  // lost. Move it to the Delete button of the row that took its place.
  focusNearRow(rowIndex, "delete");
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
// Runs once when the page opens.
fillDropdowns();
refreshSubjectSuggestions();

// The note under "Due Soon" comes from DUE_SOON_DAYS in task-logic.js,
// so the number of days lives in ONE place. Produces "Today and the next 3 days".
statDueSoonNote.textContent = "Today and the next " + daysText(DUE_SOON_DAYS);

renderPage();