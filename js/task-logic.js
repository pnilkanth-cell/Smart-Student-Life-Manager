// ==========================================================
// task-logic.js — Assignment & Task Manager: data rules and calculations
//
// Like expense-logic.js, this file contains NO code that touches the
// page (no getElementById, no forms, no buttons). That means:
//   • Every function can be tested in the console with made-up data.
//   • The dashboard (Step 8) can load it safely.
// The page code (form, list, buttons) goes in tasks.js (step 7.4).
//
// Needs storage.js and utils.js loaded BEFORE it. It uses loadData,
// STORAGE_KEYS, getTodayString and isValidDateString.
//
// Every function that depends on today's date takes "today" as an
// optional LAST argument. If you leave it out, the real date is used.
// Tests pass a fixed date, so they give the same answers on any day.
//
// Sections:
//   1. Settings, types and priorities
//   2. Dates
//   3. Checking data
//   4. Loading saved tasks
//   5. Status of a task
//   6. Sorting and filtering
//   7. Counts and upcoming deadlines
//   8. Subject suggestions
// ==========================================================


// ---------- 1. SETTINGS, TYPES AND PRIORITIES ----------
// Every script on a page shares ONE global space, so these names must
// not be declared anywhere else (attendance.js and expense-logic.js
// use different names on purpose).
const MAX_TASK_TITLE_LENGTH = 80;
const MAX_TASK_SUBJECT_LENGTH = 50;
const DUE_SOON_DAYS = 3;                 // "soon" = due within this many days
const MAX_DEADLINE_YEAR = 2100;
const MS_PER_DAY = 24 * 60 * 60 * 1000;  // milliseconds in one day

// We save the KEY ("assignment") and show the label and icon.
const TASK_TYPES = [
  { key: "assignment", label: "Assignment", icon: "📘" },
  { key: "personal",   label: "Personal",   icon: "👤" }
];

// "rank" is used for sorting: a smaller rank comes first.
// "color" is the colour word used for badge classes, like badge-danger.
const TASK_PRIORITIES = [
  { key: "high",   label: "High",   rank: 1, color: "danger" },
  { key: "medium", label: "Medium", rank: 2, color: "warning" },
  { key: "low",    label: "Low",    rank: 3, color: "info" }
];

// Label and colour word for each task status (see section 5)
const TASK_STATUS_INFO = {
  completed: { color: "success", label: "Completed" },
  overdue:   { color: "danger",  label: "Overdue" },
  today:     { color: "warning", label: "Due today" },
  soon:      { color: "warning", label: "Due soon" },
  later:     { color: "info",    label: "Upcoming" }
};

// Each returns the matching object, or undefined if the key is unknown
function getTaskType(key) {
  return TASK_TYPES.find(function (type) {
    return type.key === key;
  });
}

function getPriority(key) {
  return TASK_PRIORITIES.find(function (priority) {
    return priority.key === key;
  });
}

function isValidTypeKey(key) {
  return getTaskType(key) !== undefined;
}

function isValidPriorityKey(key) {
  return getPriority(key) !== undefined;
}


// ---------- 2. DATES ----------

// "2026-12-06" → a Date at midnight LOCAL time. We build it from its
// parts, because new Date("2026-12-06") would read it as UTC and could
// give the wrong day in India (the same trap as in Step 4).
function dateStringToDate(dateString) {
  const parts = dateString.split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

// Days from today until the deadline:
//   positive → in the future   (3 = in three days)
//   0        → today
//   negative → in the past     (-2 = two days ago)
// Math.round absorbs the odd 23- or 25-hour day when clocks change.
function daysUntil(deadline, today = getTodayString()) {
  const difference = dateStringToDate(deadline) - dateStringToDate(today);
  return Math.round(difference / MS_PER_DAY);
}

// A real date, from the year 2000 up to MAX_DEADLINE_YEAR.
// Past dates are allowed on purpose (see 7.1).
function isValidDeadline(text) {
  return isValidDateString(text) && Number(text.slice(0, 4)) <= MAX_DEADLINE_YEAR;
}


// ---------- 3. CHECKING DATA ----------

// Checks that one saved item really looks like a task. Bad items are
// skipped (see loadTasks) instead of crashing the page.
function isValidTask(item) {
  return item !== null                       // typeof null is "object", so check it first
    && typeof item === "object"
    && typeof item.id === "string"
    && typeof item.title === "string" && item.title.trim() !== ""
    && isValidTypeKey(item.type)
    && typeof item.subject === "string"      // may be empty: "" means no subject
    && isValidDeadline(item.deadline)
    && isValidPriorityKey(item.priority)
    && typeof item.completed === "boolean"
    // completedAt must match: a number when completed, null when pending
    && (item.completed
          ? Number.isInteger(item.completedAt)
          : item.completedAt === null)
    && Number.isInteger(item.createdAt);
}


// ---------- 4. LOADING SAVED TASKS ----------
// The one place that reads the task list from LocalStorage. The task
// page and the dashboard both call this, so both skip damaged items.
function loadTasks() {
  return loadData(STORAGE_KEYS.tasks).filter(isValidTask);
}


// ---------- 5. STATUS OF A TASK ----------

// "1 day" but "2 days"
function daysText(count) {
  return count + (count === 1 ? " day" : " days");
}

// Returns "completed", "overdue", "today", "soon" or "later".
// A completed task is always "completed", even if its deadline passed.
function getTaskStatus(task, today = getTodayString()) {
  if (task.completed) {
    return "completed";
  }

  const days = daysUntil(task.deadline, today);

  if (days < 0) {
    return "overdue";
  }
  if (days === 0) {
    return "today";
  }
  if (days <= DUE_SOON_DAYS) {
    return "soon";
  }
  return "later";
}

// The deadline in words: "Overdue by 2 days", "Due today",
// "Due tomorrow", "Due in 5 days", or "Completed".
function describeDeadline(task, today = getTodayString()) {
  if (task.completed) {
    return "Completed";
  }

  const days = daysUntil(task.deadline, today);

  if (days < 0) {
    return "Overdue by " + daysText(-days);
  }
  if (days === 0) {
    return "Due today";
  }
  if (days === 1) {
    return "Due tomorrow";
  }
  return "Due in " + daysText(days);
}


// ---------- 6. SORTING AND FILTERING ----------

// For two PENDING tasks: earliest deadline first. Same deadline → higher
// priority first. Still tied → the one added first.
// A negative result means "a comes first".
function comparePendingTasks(a, b) {
  if (a.deadline !== b.deadline) {
    return a.deadline < b.deadline ? -1 : 1;   // dates are text, but compare correctly
  }

  const rankDifference = getPriority(a.priority).rank - getPriority(b.priority).rank;
  if (rankDifference !== 0) {
    return rankDifference;
  }

  return a.createdAt - b.createdAt;
}

// Pending tasks first (by comparePendingTasks), then completed tasks,
// most recently completed first. .filter() builds NEW lists, so sorting
// them never reorders the original list.
function sortTasks(tasks) {
  const pending = tasks
    .filter(function (task) { return !task.completed; })
    .sort(comparePendingTasks);

  const completed = tasks
    .filter(function (task) { return task.completed; })
    .sort(function (a, b) { return b.completedAt - a.completedAt; });

  return [...pending, ...completed];
}

// Keeps only the tasks that match ALL of these:
//   view        → "all", "pending", "completed" or "overdue"
//   typeKey     → "assignment", "personal", or "all"
//   priorityKey → "high", "medium", "low", or "all"
// An empty or missing value means "all".
function filterTasks(tasks, view, typeKey, priorityKey, today = getTodayString()) {
  return tasks.filter(function (task) {
    const viewMatches = !view || view === "all"
      || (view === "pending" && !task.completed)
      || (view === "completed" && task.completed)
      || (view === "overdue" && getTaskStatus(task, today) === "overdue");

    const typeMatches = !typeKey || typeKey === "all" || task.type === typeKey;
    const priorityMatches = !priorityKey || priorityKey === "all" || task.priority === priorityKey;

    return viewMatches && typeMatches && priorityMatches;
  });
}


// ---------- 7. COUNTS AND UPCOMING DEADLINES ----------

// Numbers for the summary cards:
//   total, pending, completed
//   overdue        → pending with a deadline before today
//   dueToday       → pending due today
//   dueSoon        → pending due today up to DUE_SOON_DAYS days away
//                    (INCLUDES dueToday, but not overdue tasks)
//   completionRate → % of all tasks that are completed, rounded DOWN
//                    so it only shows 100 when every task is done
function calculateTaskCounts(tasks, today = getTodayString()) {
  const counts = {
    total: tasks.length,
    pending: 0,
    completed: 0,
    overdue: 0,
    dueToday: 0,
    dueSoon: 0,
    completionRate: 0
  };

  tasks.forEach(function (task) {
    if (task.completed) {
      counts.completed++;
      return;                                // nothing more to count for this task
    }

    counts.pending++;

    const days = daysUntil(task.deadline, today);

    if (days < 0) {
      counts.overdue++;
    }
    if (days === 0) {
      counts.dueToday++;
    }
    if (days >= 0 && days <= DUE_SOON_DAYS) {
      counts.dueSoon++;
    }
  });

  // Multiply first, divide last, round DOWN (same idea as in Attendance)
  if (counts.total > 0) {
    counts.completionRate = Math.floor((counts.completed * 100) / counts.total);
  }

  return counts;
}

// The next pending tasks due today or later, soonest first.
//   limit → how many to return. Leave it out to get them all.
// Overdue and completed tasks are NOT included.
function getUpcomingTasks(tasks, limit, today = getTodayString()) {
  const upcoming = tasks.filter(function (task) {
    return !task.completed && daysUntil(task.deadline, today) >= 0;
  });

  return sortTasks(upcoming).slice(0, limit);   // slice(0, undefined) keeps everything
}


// ---------- 8. SUBJECT SUGGESTIONS ----------
// The task form will offer these in a suggestion list. The subject is
// still saved as plain TEXT, so a suggestion is just a typing shortcut.

// Names of the subjects saved by the Attendance Manager. Read-only:
// this never changes your Attendance data. Damaged items are skipped.
function loadSubjectNames() {
  return loadData(STORAGE_KEYS.subjects)
    .filter(function (item) {
      return item !== null
        && typeof item === "object"
        && typeof item.name === "string"
        && item.name.trim() !== "";
    })
    .map(function (item) {
      return item.name.trim();
    });
}

// Combines Attendance subject names with subjects already used on tasks.
// Duplicates are removed ignoring capital letters (the first spelling
// wins), empty text is skipped, and the result is sorted A to Z.
function buildSubjectSuggestions(subjectNames, tasks) {
  const seen = new Set();                    // a Set remembers values it has seen
  const names = [];

  function addName(name) {
    if (typeof name !== "string") {
      return;
    }

    const clean = name.trim();
    const lower = clean.toLowerCase();

    if (clean !== "" && !seen.has(lower)) {
      seen.add(lower);
      names.push(clean);
    }
  }

  subjectNames.forEach(addName);
  tasks.forEach(function (task) {
    addName(task.subject);
  });

  return names.sort(function (a, b) {
    return a.localeCompare(b, "en", { sensitivity: "base" });
  });
}




// ---------- 9. DASHBOARD HELPERS ----------

// How many PENDING tasks each type has, e.g. { assignment: 3, personal: 2 }.
// Every type in TASK_TYPES is always present (0 if it has none), so the
// dashboard can read counts.assignment without checking first.
function countPendingByType(tasks) {
  const counts = {};

  TASK_TYPES.forEach(function (type) {
    counts[type.key] = 0;
  });

  tasks.forEach(function (task) {
    // The second part skips a task of an unknown type instead of crashing
    if (!task.completed && counts[task.type] !== undefined) {
      counts[task.type]++;
    }
  });

  return counts;
}