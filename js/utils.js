// ==========================================================
// utils.js — small helper functions shared by all modules
//
// Sections:
//   1. Unique IDs
//   2. Dates
//   3. Currency
//   4. Validation and safe text
//   5. Form error display
// ==========================================================


// ---------- 1. UNIQUE IDS ----------
// Every subject, expense and task gets an ID so we can find, edit or
// delete exactly that item, even if two items share the same name.
// Example result: "m4k2x9qa1b3c"
function generateId() {
  // Current time + random characters, written in base 36 (0-9 and a-z)
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}


// ---------- 2. DATES ----------
// Returns today's date as "YYYY-MM-DD", e.g. "2026-12-01".
// This is the format <input type="date"> uses.
// We build it by hand because new Date().toISOString() uses UTC time,
// which gives the WRONG day in India between midnight and 5:30 AM.
function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0"); // months start at 0
  const day = String(now.getDate()).padStart(2, "0");        // "5" becomes "05"
  return year + "-" + month + "-" + day;
}

// Turns "2026-12-01" into "1 Dec 2026" for display.
function formatDate(dateString) {
  if (!dateString) {
    return "";
  }

  // Split into parts so the browser reads it as a LOCAL date
  const parts = dateString.split("-");
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));

  // If the text wasn't a real date, show it unchanged
  if (isNaN(date.getTime())) {
    return dateString;
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}


// ---------- 3. CURRENCY ----------
// Turns 3450 into "₹3,450" and 1234567.5 into "₹12,34,567.50"
// (en-IN uses the Indian lakh/crore grouping).
function formatCurrency(amount) {
  const number = Number(amount) || 0;                // bad input becomes 0
  const decimals = Number.isInteger(number) ? 0 : 2; // show paise only if needed

  return number.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}


// ---------- 4. VALIDATION AND SAFE TEXT ----------
// True if the value is empty or only spaces: "", "   ", null, undefined
function isEmpty(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

// Makes user-typed text safe to place inside HTML.
// Without this, a subject named <b>Hi</b> would be treated as real
// HTML and break the page. We use it whenever we build HTML from user text.
function escapeHTML(text) {
  return String(text)
    .replace(/&/g, "&amp;")   // must be first, or it would break the others
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


// ---------- 5. FORM ERROR DISPLAY ----------
// These work with the form structure from Step 2:
//   <div class="form-group">
//     <input class="form-control">
//     <small class="form-error"></small>
//   </div>
// The input and the error message must be inside the same .form-group.

// Shows a red border and the message under the input
function showFieldError(input, message) {
  input.classList.add("input-error");

  const errorElement = input.parentElement.querySelector(".form-error");
  if (errorElement) {
    errorElement.textContent = message;
  }
}

// Removes the red border and empties the message
// (CSS hides an empty .form-error automatically)
function clearFieldError(input) {
  input.classList.remove("input-error");

  const errorElement = input.parentElement.querySelector(".form-error");
  if (errorElement) {
    errorElement.textContent = "";
  }
}

// Clears every error in a form, for example before re-checking it
function clearFormErrors(form) {
  form.querySelectorAll(".input-error").forEach(function (input) {
    clearFieldError(input);
  });
}



// ---------- 6. DATE CHECKING ----------
// True only for a REAL date written as "YYYY-MM-DD".
// The regular expression checks the shape. Then we build the date and
// confirm it did not "roll over": new Date(2026, 1, 30) silently becomes
// 2 March, so "2026-02-30" would pass the shape check but fail this one.
// Used by the Expense Tracker and the Task Manager.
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