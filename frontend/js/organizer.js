// =========================================================
// StudyMate AI - Study Organizer
// Subjects (with topics inside them) and tasks with deadlines.
// Same pattern as flashcards.js:
//   change the data -> save it -> draw the page again
// =========================================================

// The name (key) we use to save our data inside localStorage.
const STORAGE_KEY = "studymate-organizer";

// ---------- 1. Grab the HTML elements we need ----------
const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const taskSubject = document.getElementById("task-subject");
const taskDeadline = document.getElementById("task-deadline");
const taskList = document.getElementById("task-list");
const taskEmpty = document.getElementById("task-empty");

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
let data = loadData();

// ---------- 3. Saving and loading ----------

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);

  // First visit: nothing is saved yet, so start with two empty lists.
  if (saved === null) {
    return { subjects: [], tasks: [] };
  }

  return JSON.parse(saved);
}

// Call this after EVERY change: it saves the data, then redraws the page.
function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  render();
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
    task.done = !task.done; // ! flips true to false, and false to true
    saveAndRender();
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
    topic.done = !topic.done;
    saveAndRender();
  }));

  item.appendChild(createRemoveButton("Delete topic " + topic.name, function () {
    deleteTopic(subject, topic.id);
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

function addTask(title, subjectId, deadline) {
  data.tasks.push({
    id: Date.now(), // current time in milliseconds = a simple unique id
    title: title,
    subjectId: subjectId,
    deadline: deadline,
    done: false,
  });
  saveAndRender();
}

function deleteTask(id) {
  if (!confirm("Delete this task?")) {
    return;
  }
  data.tasks = data.tasks.filter(function (task) {
    return task.id !== id;
  });
  saveAndRender();
}

function addSubject(name) {
  data.subjects.push({ id: Date.now(), name: name, topics: [] });
  saveAndRender();
}

function deleteSubject(id) {
  if (!confirm("Delete this subject and its topics? Its tasks will stay in your to-do list.")) {
    return;
  }
  data.subjects = data.subjects.filter(function (subject) {
    return subject.id !== id;
  });
  // Tasks of this subject stay, but now they have no subject.
  for (const task of data.tasks) {
    if (task.subjectId === id) {
      task.subjectId = null;
    }
  }
  saveAndRender();
}

function addTopic(subject, name) {
  if (name === "") {
    alert("Please type a topic name.");
    return;
  }
  subject.topics.push({ id: Date.now(), name: name, done: false });
  saveAndRender();

  // Drawing the page again made a new input box, so put the cursor
  // back in it. Now you can type several topics quickly.
  document.getElementById("topic-input-" + subject.id).focus();
}

function deleteTopic(subject, topicId) {
  if (!confirm("Delete this topic?")) {
    return;
  }
  subject.topics = subject.topics.filter(function (topic) {
    return topic.id !== topicId;
  });
  saveAndRender();
}

// ---------- 9. Handle the two main forms ----------

taskForm.addEventListener("submit", function (event) {
  event.preventDefault(); // stop the page from reloading

  const title = taskInput.value.trim();
  if (title === "") {
    alert("Please type a task.");
    return;
  }

  // A dropdown always gives us text, but our ids are numbers.
  // Number("123") turns the text into the number 123.
  const subjectId = taskSubject.value === "" ? null : Number(taskSubject.value);

  addTask(title, subjectId, taskDeadline.value);
  taskForm.reset();
  taskInput.focus();
});

subjectForm.addEventListener("submit", function (event) {
  event.preventDefault();

  const name = subjectInput.value.trim();
  if (name === "") {
    alert("Please type a subject name.");
    return;
  }

  addSubject(name);
  subjectForm.reset();
  subjectInput.focus();
});

// ---------- 10. Start ----------
// Draw the saved data when the page first loads.
render();
