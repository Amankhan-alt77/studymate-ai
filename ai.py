"""Talks to the Gemini AI. Only the backend uses this file.

The browser never sees the API key: it asks our server, and our server
asks Gemini.
"""

import json
import os

import requests

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
TIMEOUT_SECONDS = 90


class AIError(Exception):
    """A problem with the AI, with a message that is safe to show the user."""

    def __init__(self, message, status=502):
        super().__init__(message)
        self.message = message
        self.status = status


def is_ready():
    """True when a key has been added to .env."""
    return bool(os.environ.get("GEMINI_API_KEY", "").strip())


# ---------- The shape of each answer ----------
# A "schema" describes the exact JSON we want back. Without one, the AI
# replies in free text, which our code could not read reliably.

def _text_object(*names):
    """Schema for an object where every field is text."""
    return {
        "type": "object",
        "properties": {name: {"type": "string"} for name in names},
        "required": list(names),
    }


EXPLAIN_SCHEMA = _text_object("explanation", "example")
EXPLAIN_SCHEMA["properties"]["key_points"] = {"type": "array", "items": {"type": "string"}}
EXPLAIN_SCHEMA["required"].append("key_points")

FLASHCARDS_SCHEMA = {"type": "array", "items": _text_object("question", "answer")}

QUIZ_QUESTION = _text_object("question", "explanation")
QUIZ_QUESTION["properties"]["options"] = {"type": "array", "items": {"type": "string"}}
QUIZ_QUESTION["properties"]["answer_index"] = {"type": "integer"}
QUIZ_QUESTION["required"] += ["options", "answer_index"]
QUIZ_SCHEMA = {"type": "array", "items": QUIZ_QUESTION}


# ---------- Asking the AI ----------

def _ask(prompt, schema):
    """Send a prompt to Gemini and return its answer as Python data."""
    if not is_ready():
        raise AIError("The AI is not set up yet. Add GEMINI_API_KEY to the .env file.", 503)

    # "or" also covers an empty GEMINI_MODEL= line in .env
    model = os.environ.get("GEMINI_MODEL") or "gemini-3.8-flash"
    try:
        response = requests.post(
            API_URL.format(model=model),
            headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"].strip()},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "responseJsonSchema": schema,
                },
            },
            timeout=TIMEOUT_SECONDS,
        )
    except requests.Timeout:
        raise AIError("The AI took too long to answer. Please try again.", 504)
    except requests.RequestException:
        raise AIError("Could not reach the AI. Check the internet connection.")

    if response.status_code == 429:
        raise AIError("The free AI limit is used up for now. Try again later.", 429)
    if response.status_code != 200:
        # Printed in the terminal for the developer, not shown to visitors.
        print("Gemini error", response.status_code, response.text[:500])
        raise AIError("The AI returned an error. The details are in the server terminal.")

    try:
        parts = response.json()["candidates"][0]["content"]["parts"]
        # Newer models can include their "thoughts". We only want the answer.
        text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        return json.loads(text)
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise AIError("The AI gave an answer we could not read. Please try again.")


def _is_text(value):
    return isinstance(value, str) and value.strip() != ""


# AI can make mistakes, so we check its data before we use it.

def explain(topic):
    result = _ask(
        "You are a friendly tutor for university students whose first language "
        "may not be English. Explain the topic below in simple, plain English. "
        "Define every technical term. Use short paragraphs and no Markdown. "
        "Give one real-life example and 3 to 5 key points.\n\nTopic: " + topic,
        EXPLAIN_SCHEMA,
    )
    if (
        not isinstance(result, dict)
        or not _is_text(result.get("explanation"))
        or not _is_text(result.get("example"))
        or not isinstance(result.get("key_points"), list)
    ):
        raise AIError("The AI answer was incomplete. Please try again.")
    return {
        "explanation": result["explanation"],
        "example": result["example"],
        "key_points": [point for point in result["key_points"] if _is_text(point)],
    }


def make_flashcards(topic, count):
    result = _ask(
        f"Write exactly {count} study flashcards for a university student about "
        "the topic below. Keep each question short and each answer under 40 "
        "words. Use simple English and no Markdown.\n\nTopic: " + topic,
        FLASHCARDS_SCHEMA,
    )
    cards = [
        {"question": card["question"].strip(), "answer": card["answer"].strip()}
        for card in (result if isinstance(result, list) else [])
        if isinstance(card, dict) and _is_text(card.get("question")) and _is_text(card.get("answer"))
    ]
    if not cards:
        raise AIError("The AI did not make any usable cards. Please try again.")
    return cards[:count]


def _is_good_question(item):
    if not isinstance(item, dict):
        return False
    options = item.get("options")
    answer = item.get("answer_index")
    return (
        _is_text(item.get("question"))
        and _is_text(item.get("explanation"))
        and isinstance(options, list)
        and len(options) == 4
        and all(_is_text(option) for option in options)
        and type(answer) is int
        and 0 <= answer <= 3
    )


def make_quiz(topic, count):
    result = _ask(
        f"Write exactly {count} multiple-choice questions for a university "
        "student about the topic below. Give each question 4 different options "
        "with only one correct. answer_index is the position of the correct "
        "option, counting from 0. Vary that position. Explain the correct answer "
        "in one or two simple sentences. Use no Markdown.\n\nTopic: " + topic,
        QUIZ_SCHEMA,
    )
    questions = [q for q in (result if isinstance(result, list) else []) if _is_good_question(q)]
    if not questions:
        raise AIError("The AI did not make a usable quiz. Please try again.")
    return questions[:count]
