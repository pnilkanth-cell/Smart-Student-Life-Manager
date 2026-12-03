// ==========================================================
// expense-logic.js — Expense Tracker: data rules and calculations
//
// This file contains NO code that touches the page (no getElementById,
// no forms, no buttons). That is on purpose:
//   • Every function can be tested in the console with made-up data.
//   • The dashboard (Step 8) can load this file safely, because it
//     does not expect an expense form to exist.
// The page code (form, list, buttons) goes in expenses.js (step 6.4).
//
// Needs storage.js and utils.js loaded BEFORE it
// (it uses loadData, STORAGE_KEYS and getTodayString).
//
// Sections:
//   1. Settings and categories
//   2. Dates and months
//   3. Checking data
//   4. Loading saved expenses
//   5. Sorting and filtering
//   6. Totals
// ==========================================================


// ---------- 1. SETTINGS AND CATEGORIES ----------
// Remember: every script on a page shares ONE global space, so a name
// like MAX_AMOUNT can only be declared once. expenses.js must not
// declare these names again.
const MAX_AMOUNT = 1000000;      // largest single expense: ₹10,00,000
const MAX_TITLE_LENGTH = 60;     // longest description we accept

// The fixed category list. We save the KEY, and show the label and icon.
const EXPENSE_CATEGORIES = [
  { key: "food",          label: "Food",               icon: "🍔" },
  { key: "transport",     label: "Transport",          icon: "🚌" },
  { key: "books",         label: "Books & Stationery", icon: "📚" },
  { key: "entertainment", label: "Entertainment",      icon: "🎬" },
  { key: "bills",         label: "Bills & Rent",       icon: "🏠" },
  { key: "shopping",      label: "Shopping",           icon: "🛍️" },
  { key: "health",        label: "Health",             icon: "💊" },
  { key: "other",         label: "Other",              icon: "📦" }
];

// Returns the category object for a key, or undefined if there is none
function getCategory(key) {
  return EXPENSE_CATEGORIES.find(function (category) {
    return category.key === key;
  });
}

function isValidCategoryKey(key) {
  return getCategory(key) !== undefined;
}


// ---------- 2. DATES AND MONTHS ----------

// True only for a REAL date written as "YYYY-MM-DD".
// The regular expression checks the shape. Then we build the date and
// confirm it did not "roll over": new Date(2026, 1, 30) silently becomes
// 2 March, so "2026-02-30" would pass the shape check but fail this one.
function isValidDateString(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }

  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8, 10));

  if (year < 2000) {
    return false;
  }

  const date = new Date(year, month - 1, day);   // months start at 0
  return date.getFullYear() === year
    && date.getMonth() === month - 1
    && date.getDate() === day;
}

// Is this date later than today? Both dates are "YYYY-MM-DD", so plain
// text comparison puts them in the right order. Only pass valid dates.
function isFutureDate(dateString) {
  return dateString > getTodayString();
}

// "2026-12-15" → "2026-12"  (the first 7 characters)
function getMonthKey(dateString) {
  return dateString.slice(0, 7);
}

// The current month as a month key, e.g. "2026-12"
function getCurrentMonthKey() {
  return getTodayString().slice(0, 7);
}

// True for "2026-12", false for "2026-13", "2026-1" or ""
function isValidMonthKey(text) {
  return typeof text === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(text);
}

// "2026-12" → "December 2026". Returns "" if it is not a month key.
function formatMonthKey(monthKey) {
  if (!isValidMonthKey(monthKey)) {
    return "";
  }

  const date = new Date(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)) - 1, 1);

  return date.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}


// ---------- 3. CHECKING DATA ----------

// True if the number has at most 2 decimal places (rupees and paise).
// 0.29 → true, 12.345 → false. Multiplying by 100 and rounding gives the
// nearest paise value; if dividing back changes the number, there were
// extra decimals.
function hasMaxTwoDecimals(number) {
  return Math.round(number * 100) / 100 === number;
}

// Checks that one saved item really looks like an expense. Bad items
// are skipped (see loadExpenses) instead of crashing the page.
function isValidExpense(item) {
  return item !== null                       // typeof null is "object", so check it first
    && typeof item === "object"
    && typeof item.id === "string"
    && typeof item.title === "string" && item.title.trim() !== ""
    && typeof item.amount === "number" && Number.isFinite(item.amount)
    && item.amount > 0 && item.amount <= MAX_AMOUNT
    && hasMaxTwoDecimals(item.amount)
    && isValidCategoryKey(item.category)
    && isValidDateString(item.date)
    && Number.isInteger(item.createdAt);
}


// ---------- 4. LOADING SAVED EXPENSES ----------
// The one place that reads the expense list from LocalStorage. The
// expense page and the dashboard both call this, so both skip damaged items.
function loadExpenses() {
  return loadData(STORAGE_KEYS.expenses).filter(isValidExpense);
}


// ---------- 5. SORTING AND FILTERING ----------

// Newest date first. For the same date, the one added last comes first.
// [...expenses] makes a COPY first, because .sort() would otherwise
// reorder the original list.
function sortNewestFirst(expenses) {
  return [...expenses].sort(function (a, b) {
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;       // dates are text, but compare correctly
    }
    return b.createdAt - a.createdAt;
  });
}

// Keeps only the expenses that match.
//   monthKey    → "2026-12", or "" (empty) for ALL months
//   categoryKey → "food", or "all" (or left out) for ALL categories
function filterExpenses(expenses, monthKey, categoryKey) {
  return expenses.filter(function (expense) {
    const monthMatches = !monthKey || getMonthKey(expense.date) === monthKey;
    const categoryMatches = !categoryKey || categoryKey === "all" || expense.category === categoryKey;
    return monthMatches && categoryMatches;
  });
}


// ---------- 6. TOTALS ----------

// ₹120.50 → 12050 paise. Math.round removes tiny decimal errors.
function toPaise(amount) {
  return Math.round(amount * 100);
}

// Adds up a list of expenses in whole paise (exact, no decimal errors)
function sumPaise(expenses) {
  let total = 0;

  expenses.forEach(function (expense) {
    total += toPaise(expense.amount);
  });

  return total;
}

// Total in rupees. We divide by 100 ONCE, at the very end.
function calculateTotal(expenses) {
  return sumPaise(expenses) / 100;
}

// Total for one month, e.g. calculateMonthTotal(expenses, "2026-12")
// A bad or empty month key gives 0 (it never means "all months").
function calculateMonthTotal(expenses, monthKey) {
  return calculateTotal(expenses.filter(function (expense) {
    return getMonthKey(expense.date) === monthKey;
  }));
}

// Total for one day, e.g. calculateDayTotal(expenses, "2026-12-01")
function calculateDayTotal(expenses, dateString) {
  return calculateTotal(expenses.filter(function (expense) {
    return expense.date === dateString;
  }));
}

// One row per category that has at least one expense, biggest first:
//   { key, label, icon, total, count, percentage }
// "percentage" is that category's share of the whole list.
function calculateCategoryTotals(expenses) {
  const grandTotalPaise = sumPaise(expenses);

  const rows = EXPENSE_CATEGORIES.map(function (category) {
    const inCategory = expenses.filter(function (expense) {
      return expense.category === category.key;
    });
    const categoryPaise = sumPaise(inCategory);

    return {
      key: category.key,
      label: category.label,
      icon: category.icon,
      total: categoryPaise / 100,
      count: inCategory.length,
      // Multiply first, divide last, round to the nearest 0.1
      percentage: grandTotalPaise === 0
        ? 0
        : Math.round((categoryPaise * 1000) / grandTotalPaise) / 10
    };
  });

  return rows
    .filter(function (row) {
      return row.count > 0;                  // hide categories with no spending
    })
    .sort(function (a, b) {
      return b.total - a.total;              // biggest first. Ties keep the category list order
    });
}

// One row per date that has at least one expense, newest date first:
//   { date, total, count }
function calculateDailyTotals(expenses) {
  const byDate = {};                         // an object used as a lookup: date → running totals

  expenses.forEach(function (expense) {
    if (!byDate[expense.date]) {
      byDate[expense.date] = { date: expense.date, paise: 0, count: 0 };
    }
    byDate[expense.date].paise += toPaise(expense.amount);
    byDate[expense.date].count++;
  });

  return Object.values(byDate)
    .map(function (day) {
      return { date: day.date, total: day.paise / 100, count: day.count };
    })
    .sort(function (a, b) {
      return b.date.localeCompare(a.date);   // newest date first
    });
}