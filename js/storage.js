// ==========================================================
// storage.js — the ONLY file that talks to LocalStorage
//
// Other files call these functions instead of using
// localStorage directly:
//   loadData(key, defaultValue)  → get saved data
//   saveData(key, data)          → save data
//   removeData(key)              → delete one saved item
//   clearAllAppData()            → delete everything the app saved
// ==========================================================


// All storage keys live in ONE place, so a typo can't create two
// different "shelves". We will add more keys here only if needed.
const STORAGE_KEYS = {
  subjects: "ssm_subjects",   // Attendance Manager data
  expenses: "ssm_expenses",   // Expense Tracker data
  tasks: "ssm_tasks"          // Assignment & Task Manager data
};


// ---------- LOAD ----------
// Reads saved data. If nothing is saved yet (first visit) or the
// saved text is damaged, it returns defaultValue instead of crashing.
// "defaultValue = []" means: if no default is given, use an empty list.
function loadData(key, defaultValue = []) {
  try {
    const savedText = localStorage.getItem(key);

    // getItem returns null when the key does not exist yet
    if (savedText === null) {
      return defaultValue;
    }

    // Convert the saved text back into a real list/object
    const data = JSON.parse(savedText);

    // Safety check: we expected a list but found something else
    if (Array.isArray(defaultValue) && !Array.isArray(data)) {
      console.warn(`Data for "${key}" was not a list. Using the default.`);
      return defaultValue;
    }

    return data;
  } catch (error) {
    // JSON.parse throws an error if the text is damaged
    console.error(`Could not read "${key}" from LocalStorage:`, error);
    return defaultValue;
  }
}


// ---------- SAVE ----------
// Returns true if saved, false if it failed. Saving can fail if the
// browser blocks storage (e.g. some private modes) or storage is full.
// Modules will check the result and show a message if it fails.
function saveData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error(`Could not save "${key}" to LocalStorage:`, error);
    return false;
  }
}


// ---------- REMOVE ONE ITEM ----------
function removeData(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.error(`Could not remove "${key}":`, error);
  }
}


// ---------- REMOVE EVERYTHING THE APP SAVED ----------
// Object.values(STORAGE_KEYS) gives the list of all three key names.
// We only delete OUR keys, never other projects' data.
function clearAllAppData() {
  Object.values(STORAGE_KEYS).forEach(function (key) {
    removeData(key);
  });
}