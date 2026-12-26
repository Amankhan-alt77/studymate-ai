// =========================================================
// StudyMate AI - Flashcards
// Create, flip, and delete flashcards.
// Cards are saved in the database on our server (see app.py).
// Pattern: ask the server to change something -> update "cards" -> draw again
// =========================================================

// ---------- 1. Grab the HTML elements we need ----------
// document.getElementById finds an element by its id="..."
const form = document.getElementById("card-form");
const questionInput = document.getElementById("question-input");
const answerInput = document.getElementById("answer-input");
const cardList = document.getElementById("card-list");
const cardCount = document.getElementById("card-count");
const emptyMessage = document.getElementById("empty-message");
const deleteAllButton = document.getElementById("delete-all-btn");
const statusText = document.getElementById("status");
const aiForm = document.getElementById("ai-form");
const aiTopic = document.getElementById("ai-topic");
const aiCount = document.getElementById("ai-count");

// ---------- 2. Our data ----------
// "cards" is an array (a list). Each card is an object like:
// { id: 1, question: "What is CSS?", answer: "Styling for web pages" }
let cards = [];

// ---------- 3. Loading ----------

// Ask the server for our saved cards.
async function loadCards() {
  try {
    cards = await apiRequest("GET", "/api/cards");
    renderCards();
  } catch (error) {
    showStatus(statusText, error.message, true);
  }
}

// ---------- 4. Showing the cards on the page ----------

// Build ONE card's HTML elements and return them.
function createCardElement(card) {
  // <article class="flashcard">
  const article = document.createElement("article");
  article.className = "flashcard";

  // The clickable face of the card. We use a <button> so it also
  // works with the keyboard (Tab to it, press Enter to flip).
  const face = document.createElement("button");
  face.className = "flashcard-face";
  face.type = "button";

  const label = document.createElement("span");
  label.className = "flashcard-label";
  label.textContent = "Question";

  const text = document.createElement("p");
  text.className = "flashcard-text";
  // textContent (not innerHTML) shows the text exactly as typed.
  // This is safer: if someone types <script>, it shows as plain text
  // instead of running as code.
  text.textContent = card.question;

  face.appendChild(label);
  face.appendChild(text);

  // Flip: switch between showing the question and the answer.
  face.addEventListener("click", function () {
    const isFlipped = article.classList.toggle("flipped"); // add/remove the class
    if (isFlipped) {
      label.textContent = "Answer";
      text.textContent = card.answer;
    } else {
      label.textContent = "Question";
      text.textContent = card.question;
    }
  });

  // Delete button
  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-btn";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", function () {
    deleteCard(card.id);
  });

  article.appendChild(face);
  article.appendChild(deleteButton);
  return article;
}

// Clear the list and draw every card again from the "cards" array.
// Whenever the data changes, we call this so the page always matches the data.
function renderCards() {
  cardList.innerHTML = ""; // remove the old cards from the page

  for (const card of cards) {
    cardList.appendChild(createCardElement(card));
  }

  // Update the counter text ("1 card" vs "2 cards")
  if (cards.length === 1) {
    cardCount.textContent = "You have 1 card.";
  } else {
    cardCount.textContent = "You have " + cards.length + " cards.";
  }

  // Show the "No cards yet" message only when the list is empty.
  emptyMessage.hidden = cards.length > 0;
  cardCount.hidden = cards.length === 0;
  deleteAllButton.hidden = cards.length === 0;
}

// ---------- 5. Adding and deleting ----------

async function addCard(question, answer) {
  // The server saves the card and sends it back with its id.
  const newCard = await apiRequest("POST", "/api/cards", {
    question: question,
    answer: answer,
  });
  cards.push(newCard); // add to the end of the array
  renderCards();
}

async function deleteCard(id) {
  // Ask first, because deleting can't be undone.
  if (!confirm("Delete this card?")) {
    return;
  }
  try {
    await apiRequest("DELETE", "/api/cards/" + id);
    // filter keeps every card EXCEPT the one with this id.
    cards = cards.filter(function (card) {
      return card.id !== id;
    });
    renderCards();
    showStatus(statusText, "");
  } catch (error) {
    showStatus(statusText, error.message, true);
  }
}

deleteAllButton.addEventListener("click", async function () {
  if (!confirm("Delete ALL your cards? This can't be undone.")) {
    return;
  }
  try {
    await apiRequest("DELETE", "/api/cards");
    cards = [];
    renderCards();
    showStatus(statusText, "");
  } catch (error) {
    showStatus(statusText, error.message, true);
  }
});

// ---------- 6. Handle the forms ----------
form.addEventListener("submit", function (event) {
  // By default a form reloads the page when submitted. We stop that.
  event.preventDefault();

  runWithStatus(form, statusText, "Saving...", async function () {
    // .trim() removes extra spaces at the start and end.
    await addCard(questionInput.value.trim(), answerInput.value.trim());

    // Clear the form and put the cursor back in the question box.
    form.reset();
    questionInput.focus();
  });
});

aiForm.addEventListener("submit", function (event) {
  event.preventDefault();

  runWithStatus(aiForm, statusText, "Writing your cards... this can take up to a minute.", async function () {
    // The server asks the AI, saves the new cards, and sends them back.
    const newCards = await apiRequest("POST", "/api/ai/flashcards", {
      topic: aiTopic.value.trim(),
      count: Number(aiCount.value),
    });
    cards = cards.concat(newCards); // join the two lists
    renderCards();
    aiForm.reset();
  });
});

// ---------- 7. Start ----------
// Get the saved cards when the page first loads.
loadCards();
