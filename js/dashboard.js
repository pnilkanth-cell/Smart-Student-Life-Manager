// ==========================================================
// dashboard.js — Dashboard page
//
// Needs these scripts loaded BEFORE it (see the bottom of index.html):
//   storage.js, utils.js, common.js,
//   attendance-logic.js, expense-logic.js, task-logic.js
//
// The dashboard only READS. It never saves anything, so it cannot
// damage your data. All the rules and calculations live in the three
// logic files, so the numbers here are the same ones the module pages
// show. This file only connects them to the page.
//
// Sections:
//   1. Page elements
//   2. Small helpers
//   3. Attendance cards
//   4. Expense cards
//   5. Task cards and upcoming deadlines
//   6. Drawing the whole dashboard
//   7. Staying up to date
//   8. Start-up
// ==========================================================


// ---------- 1. PAGE ELEMENTS ----------
// Find each element ONCE and keep it in a variable.
// These ids must match index.html exactly (we checked them in 8.2).
const welcomeCard = document.getElementById("welcome-card");

const statSubjects = document.getElementById("stat-subjects");
const statSubjectsNote = document.getElementById("stat-subjects-note");
const statAttendance = document.getElementById("stat-attendance");
const statAttendanceNote = document.getElementById("stat-attendance-note");
const statExpenses = document.getElementById("stat-expenses");
const statExpensesNote = document.getElementById("stat-expenses-note");
const statAssignments = document.getElementById("stat-assignments");
const statPersonalNote = document.getElementById("stat-personal-note");
const statOverdueNote = document.getElementById("stat-overdue-note");

const upcomingList = document.getElementById("upcoming-list");
const upcomingEmpty = document.getElementById("upcoming-empty");

const quickAttendanceStatus = document.getElementById("quick-attendance-status");
const quickExpensesStatus = document.getElementById("quick-expenses-status");
const quickTasksStatus = document.getElementById("quick-tasks-status");

const DASHBOARD_UPCOMING_LIMIT = 5;    // how many rows the Upcoming panel shows


// ---------- 2. SMALL HELPERS ----------

// "1 subject" but "2 subjects". Works for regular words:
// pluralize(2, "personal task") gives "2 personal tasks".
function pluralize(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}

// Shown when a module's cards could not be drawn: dashes in the number
// boxes and a short message in the note lines.
function showUnavailable(valueElements, noteElements) {
  valueElements.forEach(function (element) {
    element.textContent = "–";
  });

  noteElements.forEach(function (element) {
    element.textContent = "Could not load this data";
  });
}

// Runs ONE module's drawing function. If it crashes, the error is
// reported in the Console, that module shows "unavailable", and the OTHER
// modules still draw. Returns what the drawing function returned (how many
// items the module has), or null if it crashed.
//   label           → used in the error message
//   draw            → the function that draws the module's cards
//   showUnavailable → the function that runs if drawing failed
function renderSafely(label, draw, showFallback) {
  try {
    return draw();
  } catch (error) {
    console.error("Dashboard: could not draw the " + label + " cards.", error);
    showFallback();
    return null;
  }
}


// ---------- 3. ATTENDANCE CARDS ----------
// Returns how many subjects there are.
function renderAttendanceCards() {
  const subjects = loadSubjects();               // damaged items are skipped
  const count = subjects.length;
  const hasLectures = hasRecordedLectures(subjects);
  const belowTarget = countSubjectsBelowTarget(subjects);

  // --- Total Subjects ---
  statSubjects.textContent = count;
  statSubjectsNote.textContent = count === 0 ? "No subjects yet" : "Tracked in Attendance";

  // --- Overall Attendance: a dash until a lecture has been recorded ---
  statAttendance.textContent = hasLectures
    ? calculateOverallPercentage(subjects) + "%"
    : "–";

  if (count === 0) {
    statAttendanceNote.textContent = "Add subjects in Attendance";
  } else if (!hasLectures) {
    statAttendanceNote.textContent = "No lectures recorded yet";
  } else if (belowTarget === 0) {
    statAttendanceNote.textContent = "No subjects below target";
  } else {
    statAttendanceNote.textContent = pluralize(belowTarget, "subject") + " below target";
  }

  // --- Quick Access line ---
  if (count === 0) {
    quickAttendanceStatus.textContent = "No subjects yet";
  } else if (belowTarget > 0) {
    quickAttendanceStatus.textContent = pluralize(count, "subject") + " · " + belowTarget + " below target";
  } else {
    quickAttendanceStatus.textContent = pluralize(count, "subject") + " · none below target";
  }

  return count;
}


// ---------- 4. EXPENSE CARDS ----------
// Returns how many expenses there are (in ALL months).
//   today → "YYYY-MM-DD", read once by renderDashboard
function renderExpenseCards(today) {
  const expenses = loadExpenses();               // damaged items are skipped
  const monthKey = getMonthKey(today);           // e.g. "2026-12"
  const monthName = formatMonthKey(monthKey);    // e.g. "December 2026"
  const monthCount = filterExpenses(expenses, monthKey, "all").length;

  // --- Monthly Expenses: the CURRENT month only ---
  statExpenses.textContent = formatCurrency(calculateMonthTotal(expenses, monthKey));
  statExpensesNote.textContent = monthCount === 0
    ? "No expenses in " + monthName
    : pluralize(monthCount, "transaction") + " in " + monthName;

  // --- Quick Access line ---
  const todayTotal = calculateDayTotal(expenses, today);

  if (expenses.length === 0) {
    quickExpensesStatus.textContent = "No expenses yet";
  } else if (todayTotal > 0) {
    quickExpensesStatus.textContent = formatCurrency(todayTotal) + " spent today";
  } else {
    quickExpensesStatus.textContent = "Nothing spent today";
  }

  return expenses.length;
}


// ---------- 5. TASK CARDS AND UPCOMING DEADLINES ----------

// Builds the HTML text for ONE row of the Upcoming panel.
// Backticks (template strings) let us write HTML over several lines
// and insert values with ${...}.
function buildDeadlineRow(task, today) {
  const info = TASK_STATUS_INFO[getTaskStatus(task, today)];   // colour word and label
  const type = getTaskType(task.type);

  // The details line shows the type's icon, then the subject (or the
  // type's name if there is no subject), then the date.
  const label = task.subject !== "" ? task.subject : type.label;

  // The title and subject were typed by the user, so make them safe
  // before putting them in HTML.
  return `
    <li class="upcoming-item">
      <div class="upcoming-info">
        <p class="upcoming-title">${escapeHTML(task.title)}</p>
        <p class="upcoming-meta">${type.icon} ${escapeHTML(label)} · ${formatDate(task.deadline)}</p>
      </div>
      <span class="badge badge-${info.color}">${describeDeadline(task, today)}</span>
    </li>
  `;
}

// The text shown when the Upcoming panel is empty. It depends on WHY.
function getUpcomingEmptyMessage(tasks, counts) {
  if (tasks.length === 0) {
    return "No tasks yet. Add your first task under Assignments & Tasks.";
  }

  if (counts.overdue > 0) {
    return "No upcoming deadlines, but you have " + pluralize(counts.overdue, "overdue task") + ".";
  }

  return "No upcoming deadlines. Nothing is due soon!";
}

// Draws the Upcoming Deadlines panel: your next pending tasks due today
// or later, soonest first (the same function the Task page uses).
function renderUpcoming(tasks, counts, today) {
  const upcoming = getUpcomingTasks(tasks, DASHBOARD_UPCOMING_LIMIT, today);

  if (upcoming.length === 0) {
    upcomingList.innerHTML = "";
    upcomingEmpty.textContent = getUpcomingEmptyMessage(tasks, counts);
    upcomingEmpty.hidden = false;
    return;
  }

  upcomingEmpty.hidden = true;

  // NOT ".map(buildDeadlineRow)": .map() passes the position number as
  // the SECOND argument, and that would arrive as "today". The small
  // wrapper function passes the right value (the same trap as in 7.4).
  upcomingList.innerHTML = upcoming.map(function (task) {
    return buildDeadlineRow(task, today);
  }).join("");
}

// Returns how many tasks there are (completed ones included).
function renderTaskCards(today) {
  const tasks = loadTasks();                     // damaged items are skipped
  const counts = calculateTaskCounts(tasks, today);
  const pending = countPendingByType(tasks);     // { assignment: 5, personal: 2 }

  // --- Pending Assignments: the big number counts ASSIGNMENTS only ---
  statAssignments.textContent = pending.assignment;

  // The note has two parts: "+ 2 personal tasks" and "· 1 overdue".
  // Overdue covers BOTH types, because late is late.
  let personalText = pending.personal > 0
    ? "+ " + pluralize(pending.personal, "personal task")
    : "";

  // The separator "·" only appears when there is something before it
  const overdueText = counts.overdue > 0
    ? (personalText !== "" ? " · " : "") + counts.overdue + " overdue"
    : "";

  // Nothing to report in either part: say something friendly instead
  if (personalText === "" && overdueText === "") {
    if (tasks.length === 0) {
      personalText = "No tasks yet";
    } else if (counts.pending === 0) {
      personalText = "All caught up";
    } else {
      personalText = "None overdue";
    }
  }

  statPersonalNote.textContent = personalText;
  statOverdueNote.textContent = overdueText;

  // --- Quick Access line ---
  if (tasks.length === 0) {
    quickTasksStatus.textContent = "No tasks yet";
  } else if (counts.pending === 0) {
    quickTasksStatus.textContent = "All caught up · " + counts.completed + " completed";
  } else {
    quickTasksStatus.textContent = counts.pending + " pending" +
      (counts.overdue > 0 ? " · " + counts.overdue + " overdue" : "");
  }

  renderUpcoming(tasks, counts, today);

  return tasks.length;
}


// ---------- 6. DRAWING THE WHOLE DASHBOARD ----------
// One function that refreshes everything. Anything that could have made
// the numbers old (another tab, a new day, the Back button) simply calls this.
function renderDashboard() {
  // Read the date ONCE, so every card in this redraw agrees on "today"
  const today = getTodayString();

  // Each module is drawn on its own, so a problem in one cannot stop the
  // others. Each returns how many items the module has, or null if it crashed.
  const savedCounts = [
    renderSafely("attendance", function () {
      return renderAttendanceCards();
    }, function () {
      showUnavailable([statSubjects, statAttendance],
        [statSubjectsNote, statAttendanceNote, quickAttendanceStatus]);
    }),

    renderSafely("expense", function () {
      return renderExpenseCards(today);
    }, function () {
      showUnavailable([statExpenses], [statExpensesNote, quickExpensesStatus]);
    }),

    renderSafely("task", function () {
      return renderTaskCards(today);
    }, function () {
      showUnavailable([statAssignments], [statPersonalNote, quickTasksStatus]);
      statOverdueNote.textContent = "";
      upcomingList.innerHTML = "";
      upcomingEmpty.textContent = "Could not load your tasks.";
      upcomingEmpty.hidden = false;
    })
  ];

  // The welcome card appears ONLY if all three modules loaded fine and
  // are empty. null (a crash) is not 0, so a failure never shows it.
  welcomeCard.hidden = !savedCounts.every(function (count) {
    return count === 0;
  });
}


// ---------- 7. STAYING UP TO DATE ----------

// 1. ANOTHER TAB changed our data (for example, you added a subject on
//    the Attendance page in a second tab). The browser tells every OTHER
//    tab about it with a "storage" event. event.key is null when the
//    storage was cleared completely.
window.addEventListener("storage", function (event) {
  if (event.key === null || Object.values(STORAGE_KEYS).includes(event.key)) {
    renderDashboard();
  }
});

// 2. You came back with the browser's Back or Forward button. The browser
//    may show a saved copy of the page without running our code again
//    (event.persisted is true then), so the numbers could be old.
window.addEventListener("pageshow", function (event) {
  if (event.persisted) {
    renderDashboard();
  }
});

// 3. You came back to this tab. This also fixes a dashboard left open
//    past midnight, because the date is read again.
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible") {
    renderDashboard();
  }
});


// ---------- 8. START-UP ----------
// Runs once when the page opens.
renderDashboard();