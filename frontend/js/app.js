// =========================================================
// StudyMate AI - shared helpers
// Every page loads this file first, so every page can use these.
// =========================================================

// Send a request to our Flask server and return its answer.
//   apiRequest("GET", "/api/cards")
//   apiRequest("POST", "/api/cards", { question: "...", answer: "..." })
//
// "async" means this function takes time to finish. "await" waits for the
// slow part (the network) without freezing the page.
async function apiRequest(method, url, body) {
  const options = { method: method };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body); // turn the object into JSON text
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error("Cannot reach the server. Is app.py running?");
  }

  let answer;
  try {
    answer = await response.json();
  } catch (error) {
    // This happens if the page was opened with Live Server instead of Flask.
    throw new Error("The server gave an unexpected answer. Open the app at http://127.0.0.1:5000");
  }

  // response.ok is false for errors, such as 400 (bad input) or 404 (not found).
  if (!response.ok) {
    throw new Error(answer.error || "Something went wrong.");
  }
  return answer;
}

// Show a message in a <p class="status"> element. Empty text hides it.
function showStatus(element, text, isError) {
  element.textContent = text;
  element.hidden = text === "";
  element.classList.toggle("error", isError === true);
}

// Run a slow action from a form: turn the button off (so nobody clicks twice),
// show a message while waiting, and show the error if it fails.
async function runWithStatus(form, statusElement, waitingText, action) {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  showStatus(statusElement, waitingText);
  try {
    await action();
    showStatus(statusElement, "");
  } catch (error) {
    showStatus(statusElement, error.message, true);
  } finally {
    button.disabled = false; // runs after success AND after failure
  }
}

// ---------- Deadlines (dashboard and organizer) ----------

// How many days from today until the deadline?
// 0 = today, 1 = tomorrow, -1 = yesterday
function daysUntil(deadline) {
  const today = new Date();
  today.setHours(0, 0, 0, 0); // midnight, so we compare days and not hours

  // "T00:00" means midnight in YOUR time zone. Without it, JavaScript
  // uses UTC (world time) and the answer could be one day wrong.
  const due = new Date(deadline + "T00:00");

  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  return Math.round((due - today) / millisecondsPerDay);
}

// Turn the number of days into a message people understand.
function deadlineText(days) {
  if (days < -1) return "Overdue by " + -days + " days";
  if (days === -1) return "Overdue by 1 day";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return "Due in " + days + " days";
}
