// =========================================================
// StudyMate AI - Study Organizer
// Subjects (with topics inside them) and tasks with deadlines.
// Everything is saved in the database on our server (see app.py).
// Pattern: ask the server to change something -> load the new data -> draw again
// =========================================================

// ---------- 1. Grab the HTML elements we need ----------
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const taskSubject = document.getElementById("task-subject");
const taskDeadline = document.getElementById("task-deadline");
const taskList = document.getElementById("task-list");
const taskEmpty = document.getElementById("task-empty");
const tasksLeft = document.getElementById("tasks-left");
const statusText = document.getElementById("status");

const subjectForm = document.getElementById("subject-form");
const subjectInput = document.getElementById("subject-input");
const subjectList = document.getElementById("subject-list");
const subjectEmpty = document.getElementById("subject-empty");

// ---------- 2. Our data ----------
// One object holds two arrays:
// {
//   subjects: [ { id: 1, name: "Math", topics: [ { id: 2, name: "Limits", done: false } ] } ],
//   tasks:    [ { id: 3, title: "Homework", subjectId: 1, deadline: "2027-01-15", done: false } ]
// }
// A task remembers its subject by id (subjectId), not by name.
// subjectId is null when the task has no subject.
let data = { subjects: [], tasks: [] };

// ---------- 3. Loading and saving ----------

async function loadData() {
  data = await apiRequest("GET", "/api/organizer");
  render();
}

// Call this for EVERY change: it sends the change to the server, then loads
// the newest data. Returns true if it worked and false if it failed.
async function saveChange(method, url, body) {
  try {
    await apiRequest(method, url, body);
    await loadData();
    showStatus(statusText, "");
    return true;
  } catch (error) {
    render(); // for example, puts a checkbox back to its saved state
    showStatus(statusText, error.message, true);
    return false;
  }
}

// ---------- 4. Deadlines ----------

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

// ---------- 5. Small helpers that build HTML elements ----------

// A checkbox with text next to it. onChange runs when it is clicked.
// Tasks and topics both use this, so we only write it once.
function createCheckbox(text, isDone, onChange) {
  const label = document.createElement("label");
  label.className = "check-label";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = isDone;
  checkbox.addEventListener("change", onChange);

  const span = document.createElement("span");
  span.textContent = text; // textContent is safe: it never runs as code

  label.appendChild(checkbox);
  label.appendChild(span);
  return label;
}

// A small "✕" button. "description" is read aloud by screen readers
// (tools for blind users), because "✕" alone does not explain itself.
function createRemoveButton(description, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "remove-btn";
  button.textContent = "✕";
  button.setAttribute("aria-label", description);
  button.addEventListener("click", onClick);
  return button;
}

// ---------- 6. Showing the tasks ----------

function createTaskElement(task) {
  const item = document.createElement("li");
  item.className = "task";
  if (task.done) {
    item.classList.add("done"); // CSS crosses out the text
  }

  const checkbox = createCheckbox(task.title, task.done, function () {
    // ! flips true to false, and false to true
    saveChange("PATCH", "/api/tasks/" + task.id, { done: !task.done });
  });
  item.appendChild(checkbox);

  // Show the subject name, if the task has a subject.
  const subject = data.subjects.find(function (subject) {
    return subject.id === task.subjectId;
  });
  if (subject) {
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = subject.name;
    item.appendChild(badge);
  }

  // Show the deadline. Red = overdue, orange = today or tomorrow.
  const days = daysUntil(task.deadline);
  const deadline = document.createElement("span");
  deadline.className = "deadline";
  deadline.title = task.deadline; // hover to see the exact date
  if (task.done) {
    deadline.textContent = "Done";
  } else {
    deadline.textContent = deadlineText(days);
    if (days < 0) {
      deadline.classList.add("overdue");
    } else if (days <= 1) {
      deadline.classList.add("soon");
    }
  }
  item.appendChild(deadline);

  item.appendChild(createRemoveButton("Delete task " + task.title, function () {
    deleteTask(task.id);
  }));

  return item;
}

function renderTasks() {
  taskList.innerHTML = "";

  // Unfinished tasks first, then the earliest deadline first.
  // [...data.tasks] makes a copy, so sorting does not change our saved data.
  const sortedTasks = [...data.tasks].sort(function (a, b) {
    if (a.done !== b.done) {
      return a.done ? 1 : -1; // done tasks go to the bottom
    }
    // Dates like "2027-01-15" sort correctly as plain text.
    return a.deadline.localeCompare(b.deadline);
  });

  for (const task of sortedTasks) {
    taskList.appendChild(createTaskElement(task));
  }

  // Count the tasks that are not done yet.
  const leftCount = data.tasks.filter(function (task) {
    return !task.done;
  }).length;
  if (leftCount === 0) {
    tasksLeft.textContent = "All tasks done. Great work! 🎉";
  } else if (leftCount === 1) {
    tasksLeft.textContent = "You have 1 task left.";
  } else {
    tasksLeft.textContent = "You have " + leftCount + " tasks left.";
  }

  tasksLeft.hidden = data.tasks.length === 0;
  taskEmpty.hidden = data.tasks.length > 0;
}

// Fill the subject dropdown in the task form.
function renderSubjectOptions() {
  const selected = taskSubject.value; // remember what was chosen
  taskSubject.innerHTML = "";

  // new Option(text, value) creates an <option> for a dropdown
  taskSubject.appendChild(new Option("No subject", ""));
  for (const subject of data.subjects) {
    taskSubject.appendChild(new Option(subject.name, subject.id));
  }

  taskSubject.value = selected;
  // If that subject was just deleted, go back to "No subject".
  if (taskSubject.selectedIndex === -1) {
    taskSubject.value = "";
  }
}

// ---------- 7. Showing the subjects and topics ----------

function createTopicElement(subject, topic) {
  const item = document.createElement("li");
  item.className = "topic";
  if (topic.done) {
    item.classList.add("done");
  }

  item.appendChild(createCheckbox(topic.name, topic.done, function () {
    saveChange("PATCH", "/api/topics/" + topic.id, { done: !topic.done });
  }));

  item.appendChild(createRemoveButton("Delete topic " + topic.name, function () {
    deleteTopic(topic.id);
  }));

  return item;
}

function createSubjectElement(subject) {
  const card = document.createElement("article");
  card.className = "card subject";

  // Top row: subject name and delete button
  const header = document.createElement("div");
  header.className = "subject-header";
  const title = document.createElement("h3");
  title.textContent = subject.name;
  header.appendChild(title);
  header.appendChild(createRemoveButton("Delete subject " + subject.name, function () {
    deleteSubject(subject.id);
  }));
  card.appendChild(header);

  // Progress, for example "1 of 3 topics done"
  const doneTopics = subject.topics.filter(function (topic) {
    return topic.done;
  });
  const progress = document.createElement("p");
  progress.textContent = subject.topics.length === 0
    ? "No topics yet."
    : doneTopics.length + " of " + subject.topics.length + " topics done";
  card.appendChild(progress);

  // The list of topics
  const list = document.createElement("ul");
  list.className = "topic-list";
  for (const topic of subject.topics) {
    list.appendChild(createTopicElement(subject, topic));
  }
  card.appendChild(list);

  // Small form to add a topic to THIS subject
  const form = document.createElement("form");
  form.className = "topic-form";
  const input = document.createElement("input");
  input.type = "text";
  input.id = "topic-input-" + subject.id;
  input.placeholder = "Add a topic";
  input.maxLength = 200;
  input.required = true;
  input.setAttribute("aria-label", "New topic for " + subject.name);
  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Add";
  form.appendChild(input);
  form.appendChild(button);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    addTopic(subject, input.value.trim());
  });
  card.appendChild(form);

  return card;
}

function renderSubjects() {
  subjectList.innerHTML = "";
  for (const subject of data.subjects) {
    subjectList.appendChild(createSubjectElement(subject));
  }
  subjectEmpty.hidden = data.subjects.length > 0;
}

// Draw everything again, so the page always matches the data.
function render() {
  renderSubjectOptions();
  renderTasks();
  renderSubjects();
}

// ---------- 8. Adding and deleting ----------

function deleteTask(id) {
  if (confirm("Delete this task?")) {
    saveChange("DELETE", "/api/tasks/" + id);
  }
}

function deleteSubject(id) {
  // The database deletes the topics too, and keeps the tasks (see database.py).
  if (confirm("Delete this subject and its topics? Its tasks will stay in your to-do list.")) {
    saveChange("DELETE", "/api/subjects/" + id);
  }
}

async function addTopic(subject, name) {
  const worked = await saveChange("POST", "/api/subjects/" + subject.id + "/topics", { name: name });
  if (worked) {
    // Drawing the page again made a new input box, so put the cursor
    // back in it. Now you can type several topics quickly.
    document.getElementById("topic-input-" + subject.id).focus();
  }
}

function deleteTopic(topicId) {
  if (confirm("Delete this topic?")) {
    saveChange("DELETE", "/api/topics/" + topicId);
  }
}

// ---------- 9. Handle the two main forms ----------

taskForm.addEventListener("submit", async function (event) {
  event.preventDefault(); // stop the page from reloading

  const worked = await saveChange("POST", "/api/tasks", {
    title: taskInput.value.trim(),
    // A dropdown always gives us text, but our ids are numbers.
    // Number("123") turns the text into the number 123.
    subjectId: taskSubject.value === "" ? null : Number(taskSubject.value),
    deadline: taskDeadline.value,
  });
  if (worked) {
    taskForm.reset();
    taskInput.focus();
  }
});

subjectForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const worked = await saveChange("POST", "/api/subjects", { name: subjectInput.value.trim() });
  if (worked) {
    subjectForm.reset();
    subjectInput.focus();
  }
});

// ---------- 10. Start ----------
// Get the saved data when the page first loads.
loadData().catch(function (error) {
  showStatus(statusText, error.message, true);
});
