// =========================================================
// StudyMate AI - Quizzes
// Ask the AI for questions, show them, check the answers, and
// save the result so you can see it (and try it again) later.
// =========================================================

const topicForm = document.getElementById("quiz-topic-form");
const topicInput = document.getElementById("topic-input");
const countInput = document.getElementById("count-input");
const statusText = document.getElementById("status");
const quizForm = document.getElementById("quiz-form");
const questionList = document.getElementById("question-list");
const checkButton = document.getElementById("check-btn");
const score = document.getElementById("score");
const practiceButton = document.getElementById("practice-btn");
const historyList = document.getElementById("history-list");
const historyEmpty = document.getElementById("history-empty");

// Each question looks like:
// { question: "2 + 2?", options: ["1", "2", "3", "4"], answer_index: 3, explanation: "..." }
let questions = [];
let quizTopic = "";
let wrongQuestions = [];  // filled in when the answers are checked
let isPractice = false;   // practice rounds are not saved in the history

topicForm.addEventListener("submit", function (event) {
  event.preventDefault();
  quizForm.hidden = true;

  runWithStatus(topicForm, statusText, "Writing your quiz... this can take up to a minute.", async function () {
    const topic = topicInput.value.trim();
    const newQuestions = await apiRequest("POST", "/api/ai/quiz", {
      topic: topic,
      count: Number(countInput.value),
    });
    startQuiz(topic, newQuestions, false);
  });
});

// ---------- Show the quiz ----------

function createQuestionElement(question, questionNumber) {
  // <fieldset> groups the options, and <legend> is the title of the group.
  const box = document.createElement("fieldset");
  box.className = "card question";
  const title = document.createElement("legend");
  title.textContent = (questionNumber + 1) + ". " + question.question;
  box.appendChild(title);

  question.options.forEach(function (option, optionNumber) {
    const label = document.createElement("label");
    label.className = "option";

    // Radio buttons with the same name: only one can be chosen.
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "question-" + questionNumber;
    radio.value = optionNumber;
    radio.required = true; // the browser asks for any missing answer

    const text = document.createElement("span");
    text.textContent = option;

    label.appendChild(radio);
    label.appendChild(text);
    box.appendChild(label);
  });
  return box;
}

function startQuiz(topic, newQuestions, practice) {
  quizTopic = topic;
  questions = newQuestions;
  isPractice = practice;
  showQuiz();
}

function showQuiz() {
  questionList.innerHTML = "";
  questions.forEach(function (question, number) {
    questionList.appendChild(createQuestionElement(question, number));
  });
  score.hidden = true;
  practiceButton.hidden = true;
  checkButton.hidden = false;
  quizForm.hidden = false;
}

// ---------- Check the answers ----------

quizForm.addEventListener("submit", function (event) {
  event.preventDefault();
  let correctCount = 0;
  const answers = []; // the option number chosen for each question
  wrongQuestions = [];

  questions.forEach(function (question, number) {
    const box = questionList.children[number];
    const labels = box.querySelectorAll(".option");
    const chosen = Number(box.querySelector("input:checked").value);

    answers.push(chosen);

    // Green for the right answer, red for a wrong choice.
    labels[question.answer_index].classList.add("correct");
    labels[question.answer_index].append(" ✓");
    if (chosen === question.answer_index) {
      correctCount += 1;
    } else {
      wrongQuestions.push(question);
      labels[chosen].classList.add("wrong");
      labels[chosen].append(" ✗");
    }

    for (const radio of box.querySelectorAll("input")) {
      radio.disabled = true; // no changing answers after checking
    }

    const explanation = document.createElement("p");
    explanation.className = "explanation";
    explanation.textContent = question.explanation;
    box.appendChild(explanation);
  });

  score.textContent = "Your score: " + correctCount + " out of " + questions.length;
  score.hidden = false;
  checkButton.hidden = true;
  practiceButton.hidden = wrongQuestions.length === 0;
  score.focus(); // scrolls to the score, and screen readers read it aloud

  if (!isPractice) {
    saveResult(answers);
  }
});

// Ask only the questions that were wrong. This does not use the AI.
practiceButton.addEventListener("click", function () {
  startQuiz(quizTopic, wrongQuestions, true);
  quizForm.scrollIntoView();
});

// ---------- Past quizzes ----------

async function saveResult(answers) {
  try {
    // The server works out the score again from our answers.
    await apiRequest("POST", "/api/quizzes", {
      topic: quizTopic,
      questions: questions,
      answers: answers,
    });
    await loadHistory();
  } catch (error) {
    showStatus(statusText, "Your result was not saved. " + error.message, true);
  }
}

async function loadHistory() {
  const results = await apiRequest("GET", "/api/quizzes");
  historyList.innerHTML = "";
  for (const result of results) {
    historyList.appendChild(createHistoryElement(result));
  }
  historyEmpty.hidden = results.length > 0;
}

function createHistoryElement(result) {
  const item = document.createElement("li");
  item.className = "task";

  const topic = document.createElement("span");
  topic.className = "history-topic";
  topic.textContent = result.topic;

  const points = document.createElement("span");
  points.className = "badge";
  points.textContent = result.score + " out of " + result.total;

  const day = document.createElement("span");
  day.className = "deadline";
  day.textContent = new Date(result.takenAt).toLocaleDateString(); // your time zone

  const again = document.createElement("button");
  again.type = "button";
  again.className = "small-btn";
  again.textContent = "Try again";
  again.setAttribute("aria-label", "Try the quiz " + result.topic + " again");
  again.addEventListener("click", function () {
    retakeQuiz(result.id);
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-btn";
  remove.textContent = "✕";
  remove.setAttribute("aria-label", "Delete result " + result.topic);
  remove.addEventListener("click", function () {
    deleteResult(result.id);
  });

  item.append(topic, points, day, again, remove);
  return item;
}

// Load the saved questions and start again. This does not use the AI.
async function retakeQuiz(id) {
  try {
    const quiz = await apiRequest("GET", "/api/quizzes/" + id);
    startQuiz(quiz.topic, quiz.questions, false);
    showStatus(statusText, "");
    quizForm.scrollIntoView();
  } catch (error) {
    showStatus(statusText, error.message, true);
  }
}

async function deleteResult(id) {
  if (!confirm("Delete this quiz result?")) {
    return;
  }
  try {
    await apiRequest("DELETE", "/api/quizzes/" + id);
    await loadHistory();
  } catch (error) {
    showStatus(statusText, error.message, true);
  }
}

// ---------- Start ----------
loadHistory().catch(function (error) {
  showStatus(statusText, error.message, true);
});
