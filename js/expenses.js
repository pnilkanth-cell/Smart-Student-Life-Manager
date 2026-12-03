// ==========================================================
// expenses.js — Expense Tracker page
//
// Needs these scripts loaded BEFORE it (see the bottom of expenses.html):
//   storage.js, utils.js, common.js, expense-logic.js
//
// The rules and calculations live in expense-logic.js. This file only
// connects them to the page: the form, the month picker, the filter
// and the lists.
//
// Sections:
//   1. Page elements
//   2. Current state
//   3. Setting up the dropdowns and the date field
//   4. Showing things on the page
//   5. The add-expense form
//   6. Month picker and category filter
//   7. Start-up
// ==========================================================


// ---------- 1. PAGE ELEMENTS ----------
// Find each element ONCE and keep it in a variable.
// These ids must match expenses.html exactly (we checked them in 6.2).
const pageAlert = document.getElementById("page-alert");
const monthInput = document.getElementById("month-filter");
const thisMonthButton = document.getElementById("this-month-button");

const statToday = document.getElementById("stat-today");
const statMonthLabel = document.getElementById("stat-month-label");
const statMonth = document.getElementById("stat-month");
const statCount = document.getElementById("stat-count");
const statTopCategory = document.getElementById("stat-top-category");

const expenseForm = document.getElementById("expense-form");
const titleInput = document.getElementById("expense-title");
const amountInput = document.getElementById("expense-amount");
const categorySelect = document.getElementById("expense-category");
const dateInput = document.getElementById("expense-date");

const categoryChart = document.getElementById("category-chart");
const chartEmpty = document.getElementById("chart-empty");
const categoryFilter = document.getElementById("category-filter");
const resultsSummary = document.getElementById("results-summary");
const emptyState = document.getElementById("empty-state");
const emptyStateText = document.getElementById("empty-state-text");
const expenseList = document.getElementById("expense-list");

// The earliest year we accept (the same rule as isValidDateString)
const EARLIEST_YEAR = 2000;


// ---------- 2. CURRENT STATE ----------
// "expenses" is the ONE list the whole page works with. It is loaded
// from LocalStorage when the page opens (damaged items are skipped by
// loadExpenses), and every change is saved back with saveData().
let expenses = loadExpenses();

// What the page is currently showing
let selectedMonth = getCurrentMonthKey();   // e.g. "2026-12"
let selectedCategory = "all";               // "all" or a category key


// ---------- 3. SETTING UP THE DROPDOWNS AND THE DATE FIELD ----------

// Fills BOTH dropdowns from EXPENSE_CATEGORIES (expense-logic.js), so
// the category list exists in ONE place only.
// new Option(text, value) creates an <option>. The text is never read
// as HTML, so no escaping is needed. An option can only live in one
// dropdown, so we create two.
function fillCategoryDropdowns() {
  EXPENSE_CATEGORIES.forEach(function (category) {
    const label = category.icon + " " + category.label;

    categorySelect.add(new Option(label, category.key));
    categoryFilter.add(new Option(label, category.key));
  });
}

// Today's date in the date field, and a "no later than today" limit
function setupDateInput() {
  const today = getTodayString();

  dateInput.max = today;
  dateInput.value = today;
}


// ---------- 4. SHOWING THINGS ON THE PAGE ----------

// "1 expense" but "2 expenses"
function expenseWord(count) {
  return count === 1 ? "expense" : "expenses";
}

// Fills the four summary cards.
//   monthExpenses → only the expenses of the selected month
function renderSummary(monthExpenses) {
  // Spent Today always uses ALL expenses, whatever month is shown
  statToday.textContent = formatCurrency(calculateDayTotal(expenses, getTodayString()));

  statMonth.textContent = formatCurrency(calculateTotal(monthExpenses));
  statCount.textContent = monthExpenses.length;

  statMonthLabel.textContent = selectedMonth === getCurrentMonthKey()
    ? "Spent This Month"
    : "Spent in " + formatMonthKey(selectedMonth);

  // calculateCategoryTotals puts the biggest category first
  const categoryRows = calculateCategoryTotals(monthExpenses);

  statTopCategory.textContent = categoryRows.length > 0
    ? categoryRows[0].icon + " " + categoryRows[0].label
    : "–";
}

// Draws one bar per category that has spending in the selected month
function renderChart(monthExpenses) {
  const rows = calculateCategoryTotals(monthExpenses);

  if (rows.length === 0) {
    categoryChart.innerHTML = "";
    chartEmpty.hidden = false;
    return;
  }

  chartEmpty.hidden = true;

  // Bars are relative to the BIGGEST category, so the biggest bar is
  // always full. (Amounts are at least ₹0.01, so we never divide by 0.)
  const biggest = rows[0].total;

  categoryChart.innerHTML = rows.map(function (row) {
    // Rounded to one decimal, e.g. 66.7
    const barWidth = Math.round((row.total * 1000) / biggest) / 10;

    // The bar is only a picture: the label and value already say the same
    // thing in text, so screen readers skip the bar (aria-hidden).
    return `
      <div class="chart-row">
        <div class="chart-label"><span aria-hidden="true">${row.icon}</span> ${escapeHTML(row.label)}</div>
        <div class="chart-track" aria-hidden="true">
          <div class="chart-bar" style="width: ${barWidth}%;"></div>
        </div>
        <div class="chart-value">${formatCurrency(row.total)} · ${row.percentage}%</div>
      </div>
    `;
  }).join("");
}

// Builds the HTML text for ONE expense row.
// Backticks (template strings) let us write HTML over several lines
// and insert values with ${...}.
function buildExpenseItem(expense) {
  const category = getCategory(expense.category);

  // The title was typed by the user, so make it safe before putting it in HTML
  const safeTitle = escapeHTML(expense.title);

  // data-id remembers WHICH expense this row belongs to, and data-action
  // says what each button does (we use them in 6.5).
  return `
    <li class="expense-item" data-id="${escapeHTML(expense.id)}">
      <span class="expense-icon" aria-hidden="true">${category.icon}</span>
      <div class="expense-info">
        <p class="expense-title">${safeTitle}</p>
        <p class="expense-meta">${escapeHTML(category.label)}</p>
      </div>
      <p class="expense-amount">${formatCurrency(expense.amount)}</p>
      <div class="expense-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="edit"
                aria-label="Edit ${safeTitle}">Edit</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete"
                aria-label="Delete ${safeTitle}">Delete</button>
      </div>
    </li>
  `;
}

// Builds one card for one date: a header (date and day total) and its rows
//   day          → { date, total, count } from calculateDailyTotals
//   dayExpenses  → the expenses of that day, already in order
function buildDayGroup(day, dayExpenses) {
  return `
    <section class="card day-group">
      <div class="day-header">
        <h3 class="day-title">${formatDate(day.date)}</h3>
        <span class="day-total">${formatCurrency(day.total)}</span>
      </div>
      <ul class="expense-items">
        ${dayExpenses.map(buildExpenseItem).join("")}
      </ul>
    </section>
  `;
}

// The text shown when the list is empty. It depends on WHY it is empty.
function getEmptyMessage() {
  if (expenses.length === 0) {
    return "Add your first expense using the form above.";
  }

  const monthName = formatMonthKey(selectedMonth);

  if (selectedCategory === "all") {
    return "No expenses recorded for " + monthName + ".";
  }

  return "No " + getCategory(selectedCategory).label + " expenses recorded for " + monthName + ".";
}

// Draws the history list: one card per date, newest date first
//   visibleExpenses → the expenses that pass BOTH the month and category filters
function renderHistory(visibleExpenses) {
  const count = visibleExpenses.length;

  resultsSummary.textContent = "Showing " + count + " " + expenseWord(count) +
    " · " + formatCurrency(calculateTotal(visibleExpenses));

  if (count === 0) {
    expenseList.innerHTML = "";
    emptyStateText.textContent = getEmptyMessage();
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;

  // One sorted copy, newest first (by date, then by createdAt)
  const sorted = sortNewestFirst(visibleExpenses);

  // calculateDailyTotals gives one row per date, newest date first.
  // For each date we pick that day's expenses out of the sorted list.
  expenseList.innerHTML = calculateDailyTotals(visibleExpenses).map(function (day) {
    const dayExpenses = sorted.filter(function (expense) {
      return expense.date === day.date;
    });

    return buildDayGroup(day, dayExpenses);
  }).join("");
}

// One function that refreshes everything. After ANY change to the
// expenses or to the month/category choice, we call this, and the page
// always matches the data.
function renderPage() {
  // Month first, then the category on top of it
  const monthExpenses = filterExpenses(expenses, selectedMonth, "all");
  const visibleExpenses = filterExpenses(monthExpenses, "", selectedCategory);

  renderSummary(monthExpenses);   // cards and chart: the whole month
  renderChart(monthExpenses);
  renderHistory(visibleExpenses); // history: month AND category
}

// The red message box at the top of the page
function showPageAlert(message) {
  pageAlert.textContent = message;
  pageAlert.scrollIntoView({ behavior: "smooth", block: "center" });
}

function hidePageAlert() {
  pageAlert.textContent = "";   // empty = hidden (CSS from 5.3)
}


// ---------- 5. THE ADD-EXPENSE FORM ----------

// Reads and checks the amount. Returns the number, or null if it is
// invalid (after showing a red message under the field).
function readAmount(input) {
  const text = input.value.trim();

  // The browser could not read what was typed as a number (e.g. just "e")
  if (input.validity.badInput) {
    showFieldError(input, "Please enter a valid amount.");
    return null;
  }

  if (text === "") {
    showFieldError(input, "Please enter the amount.");
    return null;
  }

  const amount = Number(text);

  if (!Number.isFinite(amount)) {
    showFieldError(input, "Please enter a valid amount.");
    return null;
  }

  if (amount <= 0) {
    showFieldError(input, "Amount must be greater than 0.");
    return null;
  }

  if (amount > MAX_AMOUNT) {
    showFieldError(input, "Amount can't be more than " + formatCurrency(MAX_AMOUNT) + ".");
    return null;
  }

  // 12.345 has a "fraction of a paisa", which we can't store exactly
  if (!hasMaxTwoDecimals(amount)) {
    showFieldError(input, "Use at most 2 decimal places (paise).");
    return null;
  }

  return amount;
}

// Checks all four fields. Shows EVERY problem at once (not just the first).
// Returns the cleaned values, or null if anything is wrong.
function validateExpenseForm() {
  clearFormErrors(expenseForm);    // start with a clean slate

  // --- Title ---
  let titleIsValid = true;
  const title = titleInput.value.trim();

  if (isEmpty(title)) {
    showFieldError(titleInput, "Please enter what the expense was for.");
    titleIsValid = false;
  } else if (title.length > MAX_TITLE_LENGTH) {
    showFieldError(titleInput, "Description must be " + MAX_TITLE_LENGTH + " characters or fewer.");
    titleIsValid = false;
  }

  // --- Amount ---
  const amount = readAmount(amountInput);

  // --- Category ---
  const category = categorySelect.value;
  const categoryIsValid = isValidCategoryKey(category);

  if (!categoryIsValid) {
    showFieldError(categorySelect, "Please choose a category.");
  }

  // --- Date ---
  let dateIsValid = true;
  const date = dateInput.value;

  if (date === "") {
    showFieldError(dateInput, "Please choose a date.");
    dateIsValid = false;
  } else if (!isValidDateString(date)) {
    showFieldError(dateInput, "Please enter a valid date (year " + EARLIEST_YEAR + " or later).");
    dateIsValid = false;
  } else if (isFutureDate(date)) {
    showFieldError(dateInput, "The date can't be in the future.");
    dateIsValid = false;
  }

  // We compare with "=== null" (not "!amount") on purpose, as in Attendance.
  if (!titleIsValid || amount === null || !categoryIsValid || !dateIsValid) {
    // Move the cursor to the first field with a problem
    const firstBadField = expenseForm.querySelector(".input-error");
    if (firstBadField) {
      firstBadField.focus();
    }
    return null;
  }

  return { title: title, amount: amount, category: category, date: date };
}

// Runs when the form is submitted (clicking "+ Add Expense" OR pressing Enter)
expenseForm.addEventListener("submit", function (event) {
  event.preventDefault();      // stop the browser's default page refresh
  hidePageAlert();

  const data = validateExpenseForm();
  if (data === null) {
    return;                    // errors are already showing, so stop here
  }

  const newExpense = {
    id: generateId(),
    title: data.title,
    amount: data.amount,
    category: data.category,
    date: data.date,
    createdAt: Date.now()      // a whole number of milliseconds, used for ordering
  };

  // [...expenses, newExpense] = a NEW list: all the old items plus the new one.
  // We try to save it FIRST and only use it if saving worked, so the page
  // never shows something that wasn't actually saved.
  const updatedExpenses = [...expenses, newExpense];

  if (!saveData(STORAGE_KEYS.expenses, updatedExpenses)) {
    showPageAlert("Could not save your data. Your browser may be blocking storage, or it may be full.");
    return;
  }

  expenses = updatedExpenses;

  // Make sure the new expense is VISIBLE: show its month, and all categories
  selectedCategory = "all";
  categoryFilter.value = "all";
  showMonth(getMonthKey(newExpense.date));    // also redraws the page

  // Clear what was typed, but keep the date for the next expense
  titleInput.value = "";
  amountInput.value = "";
  categorySelect.value = "";
});

// Typing in (or changing) a field removes its red error straight away
expenseForm.querySelectorAll(".form-control").forEach(function (input) {
  input.addEventListener("input", function () {
    clearFieldError(input);
  });
});


// ---------- 6. MONTH PICKER AND CATEGORY FILTER ----------

// Shows a month: remembers it, updates the picker, clears its error,
// and redraws the page.
function showMonth(monthKey) {
  selectedMonth = monthKey;
  monthInput.value = monthKey;
  clearFieldError(monthInput);
  renderPage();
}

// The month changed. A browser with a month picker always gives "2026-12"
// or "". Browsers without one show a plain text box, so we check the
// text ourselves.
monthInput.addEventListener("change", function () {
  const value = monthInput.value.trim();

  // An emptied box means "back to this month"
  if (value === "") {
    showMonth(getCurrentMonthKey());
    return;
  }

  if (!isValidMonthKey(value)) {
    showFieldError(monthInput, "Enter a month like 2026-12.");
    return;
  }

  if (Number(value.slice(0, 4)) < EARLIEST_YEAR) {
    showFieldError(monthInput, "Choose a month from the year " + EARLIEST_YEAR + " onwards.");
    return;
  }

  showMonth(value);
});

// Typing in the month box removes its error straight away
monthInput.addEventListener("input", function () {
  clearFieldError(monthInput);
});

thisMonthButton.addEventListener("click", function () {
  showMonth(getCurrentMonthKey());
});

// The category filter changed (it only affects the history list)
categoryFilter.addEventListener("change", function () {
  const value = categoryFilter.value;

  selectedCategory = (value === "all" || isValidCategoryKey(value)) ? value : "all";
  renderPage();
});


// ---------- 7. START-UP ----------
// Runs once when the page opens.
fillCategoryDropdowns();
setupDateInput();
monthInput.value = selectedMonth;
renderPage();