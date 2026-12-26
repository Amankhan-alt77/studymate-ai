// =========================================================
// StudyMate AI - Flashcards
// Create, flip, and delete flashcards.
// Cards are saved in localStorage so they survive a page refresh.
// =========================================================

// The name (key) we use to save our cards inside localStorage.
const STORAGE_KEY = "studymate-flashcards";

// ---------- 1. Grab the HTML elements we need ----------
// document.getElementById finds an element by its id="..."
const form = document.getElementById("card-form");
const questionInput = document.getElementById("question-input");
const answerInput = document.getElementById("answer-input");
const cardList = document.getElementById("card-list");
const cardCount = document.getElementById("card-count");
const emptyMessage = document.getElementById("empty-message");

// ---------- 2. Our data ----------
// "cards" is an array (a list). Each card is an object like:
// { id: 1734000000000, question: "What is CSS?", answer: "Styling for web pages" }
let cards = loadCards();

// ---------- 3. Saving and loading ----------

// Read the cards from localStorage.
// localStorage can only store text, so we saved the array as JSON text
// and now turn it back into a real array with JSON.parse.
function loadCards() {
  const saved = localStorage.getItem(STORAGE_KEY);

  // First visit: nothing is saved yet, so start with an empty list.
  if (saved === null) {
    return [];
  }

  return JSON.parse(saved);
}

// Save the current cards array into localStorage as JSON text.
function saveCards() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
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
}

// ---------- 5. Adding and deleting ----------

function addCard(question, answer) {
  const newCard = {
    id: Date.now(), // current time in milliseconds = a simple unique id
    question: question,
    answer: answer,
  };
  cards.push(newCard); // add to the end of the array
  saveCards();
  renderCards();
}

function deleteCard(id) {
  // Ask first, because deleting can't be undone.
  if (!confirm("Delete this card?")) {
    return;
  }
  // filter keeps every card EXCEPT the one with this id.
  cards = cards.filter(function (card) {
    return card.id !== id;
  });
  saveCards();
  renderCards();
}

// ---------- 6. Handle the form ----------
form.addEventListener("submit", function (event) {
  // By default a form reloads the page when submitted. We stop that.
  event.preventDefault();

  // .trim() removes extra spaces at the start and end.
  const question = questionInput.value.trim();
  const answer = answerInput.value.trim();

  // Don't allow cards that are only spaces.
  if (question === "" || answer === "") {
    alert("Please fill in both the question and the answer.");
    return;
  }

  addCard(question, answer);

  // Clear the form and put the cursor back in the question box.
  form.reset();
  questionInput.focus();
});

// ---------- 7. Start ----------
// Draw the saved cards when the page first loads.
renderCards();
