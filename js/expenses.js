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
//    1. Page elements
//    2. Current state
//    3. Setting up the dropdowns and the date field
//    4. Showing things on the page
//    5. The add-expense form
//    6. Month picker and category filter
//    7. Row buttons: edit and delete
//    8. Edit expense (pop-up window)
//    9. Delete expense (confirmation pop-up)
//   10. Start-up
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

// Checks the four fields of ANY expense form: the add form or the edit
// pop-up. Shows EVERY problem at once (not just the first).
//   form   → the <form> (its old errors are cleared first)
//   fields → the four input elements: { title, amount, category, date }
// Returns the cleaned values, or null if anything is wrong.
function validateExpenseFields(form, fields) {
  clearFormErrors(form);           // start with a clean slate

  // --- Title ---
  let titleIsValid = true;
  const title = fields.title.value.trim();

  if (isEmpty(title)) {
    showFieldError(fields.title, "Please enter what the expense was for.");
    titleIsValid = false;
  } else if (title.length > MAX_TITLE_LENGTH) {
    showFieldError(fields.title, "Description must be " + MAX_TITLE_LENGTH + " characters or fewer.");
    titleIsValid = false;
  }

  // --- Amount ---
  const amount = readAmount(fields.amount);

  // --- Category ---
  const category = fields.category.value;
  const categoryIsValid = isValidCategoryKey(category);

  if (!categoryIsValid) {
    showFieldError(fields.category, "Please choose a category.");
  }

  // --- Date ---
  let dateIsValid = true;
  const date = fields.date.value;

  if (date === "") {
    showFieldError(fields.date, "Please choose a date.");
    dateIsValid = false;
  } else if (!isValidDateString(date)) {
    showFieldError(fields.date, "Please enter a valid date (year " + EARLIEST_YEAR + " or later).");
    dateIsValid = false;
  } else if (isFutureDate(date)) {
    showFieldError(fields.date, "The date can't be in the future.");
    dateIsValid = false;
  }

  // We compare with "=== null" (not "!amount") on purpose, as before.
  if (!titleIsValid || amount === null || !categoryIsValid || !dateIsValid) {
    // Move the cursor to the first field with a problem
    const firstBadField = form.querySelector(".input-error");
    if (firstBadField) {
      firstBadField.focus();
    }
    return null;
  }

  return { title: title, amount: amount, category: category, date: date };
}

// The add form's check: the same function, with the add form's four fields.
// The submit listener below still calls validateExpenseForm(), unchanged.
function validateExpenseForm() {
  return validateExpenseFields(expenseForm, {
    title: titleInput,
    amount: amountInput,
    category: categorySelect,
    date: dateInput
  });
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

// ---------- 7. ROW BUTTONS: EDIT AND DELETE ----------

// renderPage() rebuilds every row, so the button you just used is
// replaced by a new identical one. A keyboard user would lose their
// place. This puts the cursor back on the new button.
function focusRowButton(expenseId, action) {
  const row = expenseList.querySelector('[data-id="' + expenseId + '"]');

  if (row) {
    const button = row.querySelector('[data-action="' + action + '"]');
    if (button) {
      button.focus();
    }
  }
}

// ONE listener for every button on every row (event delegation, as in
// Attendance 5.5). Rows are destroyed and rebuilt on every redraw, so the
// listener lives on the permanent parent, expenseList.
expenseList.addEventListener("click", function (event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const row = button.closest(".expense-item");
  if (!row) {
    return;
  }

  const expenseId = row.dataset.id;      // from data-id="..." on the row
  const action = button.dataset.action;  // from data-action="..." on the button

  hidePageAlert();

  if (action === "edit") {
    openEditDialog(expenseId);
  }

  if (action === "delete") {
    openDeleteDialog(expenseId);
  }
});


// ---------- 8. EDIT EXPENSE (POP-UP WINDOW) ----------

// Find the pop-up and its parts ONCE (ids from expenses.html)
const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editAlert = document.getElementById("edit-alert");
const editTitleInput = document.getElementById("edit-title");
const editAmountInput = document.getElementById("edit-amount");
const editCategorySelect = document.getElementById("edit-category");
const editDateInput = document.getElementById("edit-date");
const editCancelButton = document.getElementById("edit-cancel");

// Which expense is open in the pop-up? null means none.
let editingId = null;

// Fill the pop-up's category dropdown from the same list as the others
EXPENSE_CATEGORIES.forEach(function (category) {
  editCategorySelect.add(new Option(category.icon + " " + category.label, category.key));
});

// Opens the pop-up filled with one expense's current values
function openEditDialog(expenseId) {
  const expense = expenses.find(function (item) {
    return item.id === expenseId;
  });

  if (!expense) {
    return;
  }

  // Start clean: no old errors from a previous time the pop-up was open
  clearFormErrors(editForm);
  editAlert.textContent = "";

  editingId = expense.id;

  // Setting .value is always safe, even if the title contains quotes or
  // < > symbols, because the text is NOT treated as HTML here.
  editTitleInput.value = expense.title;
  editAmountInput.value = expense.amount;
  editCategorySelect.value = expense.category;
  editDateInput.max = getTodayString();      // no future dates (same as the add form)
  editDateInput.value = expense.date;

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
  const data = validateExpenseFields(editForm, {
    title: editTitleInput,
    amount: editAmountInput,
    category: editCategorySelect,
    date: editDateInput
  });

  if (data === null) {
    return;                    // errors are already showing
  }

  // Remember the id now: editingId is reset when the pop-up closes
  const savedId = editingId;

  // A NEW list: every expense copied unchanged, except the edited one.
  // { ...item, title: ... } means "a copy of item with these fields
  // replaced". id and createdAt are NOT replaced, so they stay the same.
  const updatedExpenses = expenses.map(function (item) {
    if (item.id !== savedId) {
      return item;
    }

    return {
      ...item,
      title: data.title,
      amount: data.amount,
      category: data.category,
      date: data.date
    };
  });

  // Save FIRST. On failure, show the error INSIDE the pop-up and leave
  // everything as it was.
  if (!saveData(STORAGE_KEYS.expenses, updatedExpenses)) {
    editAlert.textContent = "Could not save your changes. Your browser may be blocking storage, or it may be full.";
    return;
  }

  expenses = updatedExpenses;

  // FOLLOW THE EXPENSE so it never vanishes from view:
  // 1. If a category filter is on and the new category doesn't match it,
  //    switch the filter back to "All categories".
  // 2. Show the month of the (possibly new) date. If the date did not
  //    change month, this changes nothing you can see.
  if (selectedCategory !== "all" && selectedCategory !== data.category) {
    selectedCategory = "all";
    categoryFilter.value = "all";
  }

  showMonth(getMonthKey(data.date));    // also redraws the page

  editDialog.close();

  // The row was rebuilt, so put the keyboard cursor back on its Edit button
  focusRowButton(savedId, "edit");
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


// ---------- 9. DELETE EXPENSE (CONFIRMATION POP-UP) ----------

// Find the pop-up and its parts ONCE (ids from expenses.html)
const deleteDialog = document.getElementById("delete-dialog");
const deleteText = document.getElementById("delete-dialog-text");
const deleteAlert = document.getElementById("delete-alert");
const deleteCancelButton = document.getElementById("delete-cancel");
const deleteConfirmButton = document.getElementById("delete-confirm");

// Which expense is waiting to be deleted? null means none.
let deletingId = null;

// Opens the pop-up and asks "are you sure?"
function openDeleteDialog(expenseId) {
  const expense = expenses.find(function (item) {
    return item.id === expenseId;
  });

  if (!expense) {
    return;
  }

  deleteAlert.textContent = "";
  deletingId = expense.id;

  // textContent never treats text as HTML, so a title like <b>x</b> is
  // shown literally and escapeHTML() isn't needed here.
  deleteText.textContent = "Delete \"" + expense.title + "\" (" +
    formatCurrency(expense.amount) + " on " + formatDate(expense.date) +
    ")? This can't be undone.";

  deleteDialog.showModal();
}

// Runs when "Yes, Delete" is clicked
deleteConfirmButton.addEventListener("click", function () {
  if (deletingId === null) {
    return;
  }

  const removedId = deletingId;

  // Where is this row on screen? We need this to decide where the
  // keyboard cursor goes afterwards.
  const rowsBefore = Array.from(expenseList.querySelectorAll(".expense-item"));
  const removedIndex = rowsBefore.findIndex(function (row) {
    return row.dataset.id === removedId;
  });

  // .filter() keeps every expense for which the function returns true.
  // So this is "everything EXCEPT the deleted one", as a NEW list.
  const updatedExpenses = expenses.filter(function (item) {
    return item.id !== removedId;
  });

  // Save FIRST. On failure, show the error INSIDE the pop-up and leave
  // the expense in place.
  if (!saveData(STORAGE_KEYS.expenses, updatedExpenses)) {
    deleteAlert.textContent = "Could not delete this expense. Your browser may be blocking storage, or it may be full.";
    return;
  }

  expenses = updatedExpenses;
  renderPage();              // the month and filter stay exactly as they were
  deleteDialog.close();

  // The row we clicked no longer exists, so the keyboard cursor would be
  // lost. Move it to the Delete button of the row that took its place (or
  // the last row if we deleted the last one). If no rows are left, move
  // it to the "What was it for?" field of the add form.
  const rowsAfter = expenseList.querySelectorAll(".expense-item");

  if (rowsAfter.length > 0) {
    const nextRow = rowsAfter[Math.min(Math.max(removedIndex, 0), rowsAfter.length - 1)];
    nextRow.querySelector('[data-action="delete"]').focus();
  } else {
    titleInput.focus();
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
// Runs once when the page opens.
fillCategoryDropdowns();
setupDateInput();
monthInput.value = selectedMonth;
renderPage();