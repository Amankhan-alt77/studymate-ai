// =========================================================
// StudyMate AI - Quizzes
// Ask the AI for questions, show them, then check the answers.
// =========================================================

const topicForm = document.getElementById("quiz-topic-form");
const topicInput = document.getElementById("topic-input");
const countInput = document.getElementById("count-input");
const statusText = document.getElementById("status");
const quizForm = document.getElementById("quiz-form");
const questionList = document.getElementById("question-list");
const checkButton = document.getElementById("check-btn");
const score = document.getElementById("score");

// Each question looks like:
// { question: "2 + 2?", options: ["1", "2", "3", "4"], answer_index: 3, explanation: "..." }
let questions = [];

topicForm.addEventListener("submit", function (event) {
  event.preventDefault();
  quizForm.hidden = true;

  runWithStatus(topicForm, statusText, "Writing your quiz... this can take up to a minute.", async function () {
    questions = await apiRequest("POST", "/api/ai/quiz", {
      topic: topicInput.value.trim(),
      count: Number(countInput.value),
    });
    showQuiz();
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

function showQuiz() {
  questionList.innerHTML = "";
  questions.forEach(function (question, number) {
    questionList.appendChild(createQuestionElement(question, number));
  });
  score.hidden = true;
  checkButton.hidden = false;
  quizForm.hidden = false;
}

// ---------- Check the answers ----------

quizForm.addEventListener("submit", function (event) {
  event.preventDefault();
  let correctCount = 0;

  questions.forEach(function (question, number) {
    const box = questionList.children[number];
    const labels = box.querySelectorAll(".option");
    const chosen = Number(box.querySelector("input:checked").value);

    // Green for the right answer, red for a wrong choice.
    labels[question.answer_index].classList.add("correct");
    labels[question.answer_index].append(" ✓");
    if (chosen === question.answer_index) {
      correctCount += 1;
    } else {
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
  score.focus(); // scrolls to the score, and screen readers read it aloud
});
