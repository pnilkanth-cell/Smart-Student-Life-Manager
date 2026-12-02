// ==========================================================
// common.js — code shared by every page
//
// Sections:
//   1. Mobile sidebar menu (open / close)
//   2. Today's date in the top bar
// ==========================================================


// ---------- 1. MOBILE SIDEBAR MENU ----------
// Everything is inside a function so our variable names stay private.
// (All <script> files on a page share one global space. If two files
//  both declared "const sidebar", the browser would show an error.)
function setupSidebar() {
  // Find the three elements we need
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  const menuToggle = document.getElementById("menu-toggle");

  // Safety check: if one is missing (typo in an id?), stop and tell us.
  if (!sidebar || !overlay || !menuToggle) {
    console.warn("Sidebar elements not found. Check the ids in your HTML.");
    return;
  }

  function openSidebar() {
    sidebar.classList.add("open");
    overlay.classList.add("show");
    menuToggle.setAttribute("aria-expanded", "true");
  }

  function closeSidebar() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
    menuToggle.setAttribute("aria-expanded", "false");
  }

  // Clicking the ☰ button: open if closed, close if open
  menuToggle.addEventListener("click", function () {
    if (sidebar.classList.contains("open")) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  // Clicking the dark overlay closes the menu
  overlay.addEventListener("click", closeSidebar);

  // Pressing the Escape key closes the menu
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeSidebar();
    }
  });

  // If the window grows to desktop size, reset the menu state
  window.addEventListener("resize", function () {
    if (window.innerWidth >= 900) {
      closeSidebar();
    }
  });
}


// ---------- 2. TODAY'S DATE ----------
function showTodayDate() {
  const dateElement = document.getElementById("today-date");
  if (!dateElement) {
    return;
  }

  // Produces text like "Tue, 1 Dec 2026"
  dateElement.textContent = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}


// ---------- RUN ON EVERY PAGE ----------
setupSidebar();
showTodayDate();