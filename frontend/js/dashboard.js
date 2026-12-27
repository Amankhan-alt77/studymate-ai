// =========================================================
// StudyMate AI - Dashboard
// Loads your saved data and shows a short summary of it.
// =========================================================

const statusText = document.getElementById("status");
const dueList = document.getElementById("due-list");
const dueEmpty = document.getElementById("due-empty");

const DUE_SOON_DAYS = 7;
const MAX_DUE_TASKS = 5;

// Fill one number card, for example showStat("cards", 12, "Ready to review")
function showStat(name, number, note) {
  document.getElementById("stat-" + name).textContent = number;
  document.getElementById("stat-" + name + "-note").textContent = note;
}

// ---------- Tasks ----------

function showTasks(tasks) {
  // Unfinished tasks, earliest deadline first.
  const left = tasks
    .filter(function (task) { return !task.done; })
    .sort(function (a, b) { return a.deadline.localeCompare(b.deadline); });

  const overdue = left.filter(function (task) { return daysUntil(task.deadline) < 0; });
  let note = "Nothing overdue";
  if (tasks.length === 0) {
    note = "Add your first task";
  } else if (overdue.length > 0) {
    note = overdue.length + " overdue";
  }
  showStat("tasks", left.length, note);

  // Overdue tasks have negative days, so they are included too.
  const dueSoon = left.filter(function (task) {
    return daysUntil(task.deadline) <= DUE_SOON_DAYS;
  });
  dueList.innerHTML = "";
  for (const task of dueSoon.slice(0, MAX_DUE_TASKS)) {
    dueList.appendChild(createDueElement(task));
  }

  const hiddenCount = dueSoon.length - MAX_DUE_TASKS;
  if (dueSoon.length === 0) {
    dueEmpty.textContent = "Nothing due in the next " + DUE_SOON_DAYS + " days.";
  } else if (hiddenCount > 0) {
    dueEmpty.textContent = "Showing the first " + MAX_DUE_TASKS + ". " + hiddenCount + " more in the organizer.";
  }
  dueEmpty.hidden = dueSoon.length > 0 && hiddenCount <= 0;
}

function createDueElement(task) {
  const item = document.createElement("li");
  item.className = "task";

  const title = document.createElement("span");
  title.className = "history-topic";
  title.textContent = task.title;

  const days = daysUntil(task.deadline);
  const deadline = document.createElement("span");
  deadline.className = "deadline";
  deadline.title = task.deadline;
  deadline.textContent = deadlineText(days);
  if (days < 0) {
    deadline.classList.add("overdue");
  } else if (days <= 1) {
    deadline.classList.add("soon");
  }

  item.append(title, deadline);
  return item;
}

// ---------- Topics, flashcards and quizzes ----------

function showTopics(subjects) {
  let total = 0;
  let done = 0;
  for (const subject of subjects) {
    total += subject.topics.length;
    done += subject.topics.filter(function (topic) { return topic.done; }).length;
  }
  if (total === 0) {
    showStat("topics", 0, "Add a subject and its topics");
  } else {
    showStat("topics", done + " of " + total, Math.round((done / total) * 100) + "% finished");
  }
}

function showCards(cards) {
  showStat("cards", cards.length, cards.length === 0 ? "Make your first card" : "Ready to review");
}

function showLastQuiz(quizzes) {
  if (quizzes.length === 0) {
    showStat("quiz", "–", "Take your first quiz");
    return;
  }
  const last = quizzes[0]; // the server sends the newest first
  showStat("quiz", last.score + " / " + last.total, last.topic);
}

// ---------- Start ----------

async function loadDashboard() {
  // Promise.all sends the three requests together, which is faster
  // than waiting for them one by one.
  const [organizer, cards, quizzes] = await Promise.all([
    apiRequest("GET", "/api/organizer"),
    apiRequest("GET", "/api/cards"),
    apiRequest("GET", "/api/quizzes"),
  ]);
  showTasks(organizer.tasks);
  showTopics(organizer.subjects);
  showCards(cards);
  showLastQuiz(quizzes);
}

loadDashboard().catch(function (error) {
  showStatus(statusText, error.message, true);
});
