// =========================================================
// StudyMate AI - AI Explain
// Send a topic to our server, then show the explanation.
// =========================================================

const form = document.getElementById("explain-form");
const topicInput = document.getElementById("topic-input");
const statusText = document.getElementById("status");
const result = document.getElementById("result");

form.addEventListener("submit", function (event) {
  event.preventDefault(); // stop the page from reloading
  result.hidden = true;

  const topic = topicInput.value.trim();
  runWithStatus(form, statusText, "Thinking... this can take up to a minute.", async function () {
    const answer = await apiRequest("POST", "/api/ai/explain", { topic: topic });
    showExplanation(topic, answer);
  });
});

function showExplanation(topic, answer) {
  // textContent (not innerHTML) keeps this safe: whatever the AI writes
  // is shown as text and never runs as code.
  document.getElementById("result-title").textContent = topic;
  document.getElementById("result-explanation").textContent = answer.explanation;
  document.getElementById("result-example").textContent = answer.example;

  const list = document.getElementById("result-points");
  list.innerHTML = "";
  for (const point of answer.key_points) {
    const item = document.createElement("li");
    item.textContent = point;
    list.appendChild(item);
  }
  result.hidden = false;
}
