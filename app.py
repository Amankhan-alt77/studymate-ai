"""StudyMate AI - the backend (server).

Start it with:  python app.py
Then open:      http://127.0.0.1:5000

It does two jobs:
1. Sends the pages in the frontend/ folder to the browser.
2. Answers requests that start with /api/ using JSON.
"""

import json
import os
import secrets
from datetime import date, datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request
from werkzeug.exceptions import HTTPException

import ai
from database import close_db, get_db, init_db

BASE_DIR = Path(__file__).parent
load_dotenv(BASE_DIR / ".env")  # reads our secret settings

# Only frontend/ is public. Files outside it (.env, the database) are not.
app = Flask(__name__, static_folder="frontend", static_url_path="")
app.config["DATABASE"] = str(BASE_DIR / "studymate.db")
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # refuse very large requests
app.teardown_appcontext(close_db)

VISITOR_COOKIE = "studymate_visitor"
ONE_YEAR = 365 * 24 * 60 * 60

with app.app_context():
    init_db()


# ---------- Who is asking? ----------
# There are no accounts. Each browser gets a long random id in a cookie (a
# small note the browser keeps and sends back every time). Each row in the
# database belongs to one id, so visitors never see each other's data.

@app.before_request
def find_visitor():
    g.visitor = request.cookies.get(VISITOR_COOKIE)
    g.is_new_visitor = not g.visitor
    if g.is_new_visitor:
        g.visitor = secrets.token_urlsafe(32)


@app.after_request
def remember_visitor(response):
    if g.get("is_new_visitor") and request.path.startswith("/api/"):
        is_https = request.headers.get("X-Forwarded-Proto", request.scheme) == "https"
        response.set_cookie(
            VISITOR_COOKIE, g.visitor, max_age=ONE_YEAR,
            httponly=True,   # JavaScript cannot read it
            samesite="Lax",  # other websites cannot use it to change data
            secure=is_https,
        )
    return response


# ---------- Errors ----------

class BadInput(Exception):
    """The browser sent something we cannot accept."""


@app.errorhandler(BadInput)
def handle_bad_input(error):
    return jsonify(error=str(error)), 400


@app.errorhandler(ai.AIError)
def handle_ai_error(error):
    return jsonify(error=error.message), error.status


@app.errorhandler(HTTPException)
def handle_http_error(error):
    # Our JavaScript expects JSON. Normal pages keep Flask's error page.
    if request.path.startswith("/api/"):
        return jsonify(error=error.description), error.code
    return error


# ---------- Small helpers that check the input ----------
# The browser checks forms too, but anyone can skip the browser,
# so the server must always check again.

def read_json():
    data = request.get_json()
    if not isinstance(data, dict):
        raise BadInput("Expected a JSON object.")
    return data


def read_text(data, name, max_length):
    value = data.get(name)
    if not isinstance(value, str) or value.strip() == "":
        raise BadInput(f"Please fill in: {name}.")
    value = value.strip()
    if len(value) > max_length:
        raise BadInput(f"The {name} is too long (maximum {max_length} characters).")
    return value


def read_done(data):
    if not isinstance(data.get("done"), bool):
        raise BadInput("done must be true or false.")
    return data["done"]


def read_count(data):
    count = data.get("count", 5)
    if type(count) is not int or not 1 <= count <= 10:
        raise BadInput("Choose a number from 1 to 10.")
    return count


def finish_change(cursor):
    """Save a change. If no row matched, the thing does not exist."""
    get_db().commit()
    if cursor.rowcount == 0:
        return jsonify(error="Not found."), 404
    return jsonify(ok=True)


# ---------- Pages ----------

@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/api/status")
def status():
    return jsonify(ok=True, ai_ready=ai.is_ready())


# ---------- Flashcards ----------

def save_card(question, answer):
    cursor = get_db().execute(
        "INSERT INTO cards (owner, question, answer) VALUES (?, ?, ?)",
        (g.visitor, question, answer),
    )
    return {"id": cursor.lastrowid, "question": question, "answer": answer}


@app.get("/api/cards")
def list_cards():
    rows = get_db().execute(
        "SELECT id, question, answer FROM cards WHERE owner = ? ORDER BY id", (g.visitor,)
    )
    return jsonify([dict(row) for row in rows])


@app.post("/api/cards")
def add_card():
    data = read_json()
    card = save_card(read_text(data, "question", 500), read_text(data, "answer", 2000))
    get_db().commit()
    return jsonify(card), 201


@app.delete("/api/cards/<int:card_id>")
def delete_card(card_id):
    return finish_change(get_db().execute(
        "DELETE FROM cards WHERE id = ? AND owner = ?", (card_id, g.visitor)
    ))


@app.delete("/api/cards")
def delete_all_cards():
    get_db().execute("DELETE FROM cards WHERE owner = ?", (g.visitor,))
    get_db().commit()
    return jsonify(ok=True)


# ---------- Study organizer ----------

def check_subject(subject_id):
    """Stop if this subject does not exist or belongs to someone else."""
    row = None
    if type(subject_id) is int:
        row = get_db().execute(
            "SELECT id FROM subjects WHERE id = ? AND owner = ?", (subject_id, g.visitor)
        ).fetchone()
    if row is None:
        raise BadInput("That subject does not exist.")


@app.get("/api/organizer")
def get_organizer():
    db = get_db()
    subjects = [
        {"id": row["id"], "name": row["name"], "topics": []}
        for row in db.execute(
            "SELECT id, name FROM subjects WHERE owner = ? ORDER BY id", (g.visitor,)
        )
    ]
    for subject in subjects:
        for row in db.execute(
            "SELECT id, name, done FROM topics WHERE subject_id = ? ORDER BY id", (subject["id"],)
        ):
            # SQLite stores true/false as 1/0, so bool() turns it back.
            subject["topics"].append(
                {"id": row["id"], "name": row["name"], "done": bool(row["done"])}
            )

    tasks = [
        {
            "id": row["id"], "title": row["title"], "subjectId": row["subject_id"],
            "deadline": row["deadline"], "done": bool(row["done"]),
        }
        for row in db.execute("SELECT * FROM tasks WHERE owner = ? ORDER BY id", (g.visitor,))
    ]
    return jsonify(subjects=subjects, tasks=tasks)


@app.post("/api/subjects")
def add_subject():
    name = read_text(read_json(), "name", 100)
    get_db().execute("INSERT INTO subjects (owner, name) VALUES (?, ?)", (g.visitor, name))
    get_db().commit()
    return jsonify(ok=True), 201


@app.delete("/api/subjects/<int:subject_id>")
def delete_subject(subject_id):
    return finish_change(get_db().execute(
        "DELETE FROM subjects WHERE id = ? AND owner = ?", (subject_id, g.visitor)
    ))


@app.post("/api/subjects/<int:subject_id>/topics")
def add_topic(subject_id):
    name = read_text(read_json(), "name", 200)
    check_subject(subject_id)
    get_db().execute("INSERT INTO topics (subject_id, name) VALUES (?, ?)", (subject_id, name))
    get_db().commit()
    return jsonify(ok=True), 201


# A topic has no owner column. It belongs to whoever owns its subject.
OWNED_TOPIC = "id = ? AND subject_id IN (SELECT id FROM subjects WHERE owner = ?)"


@app.patch("/api/topics/<int:topic_id>")
def update_topic(topic_id):
    done = read_done(read_json())
    return finish_change(get_db().execute(
        "UPDATE topics SET done = ? WHERE " + OWNED_TOPIC, (done, topic_id, g.visitor)
    ))


@app.delete("/api/topics/<int:topic_id>")
def delete_topic(topic_id):
    return finish_change(get_db().execute(
        "DELETE FROM topics WHERE " + OWNED_TOPIC, (topic_id, g.visitor)
    ))


@app.post("/api/tasks")
def add_task():
    data = read_json()
    title = read_text(data, "title", 200)
    deadline = read_text(data, "deadline", 10)
    try:
        # Reading and rewriting it guarantees the form 2027-01-15.
        deadline = date.fromisoformat(deadline).isoformat()
    except ValueError:
        raise BadInput("Please choose a real date.")

    subject_id = data.get("subjectId")
    if subject_id is not None:
        check_subject(subject_id)

    get_db().execute(
        "INSERT INTO tasks (owner, title, subject_id, deadline) VALUES (?, ?, ?, ?)",
        (g.visitor, title, subject_id, deadline),
    )
    get_db().commit()
    return jsonify(ok=True), 201


@app.patch("/api/tasks/<int:task_id>")
def update_task(task_id):
    done = read_done(read_json())
    return finish_change(get_db().execute(
        "UPDATE tasks SET done = ? WHERE id = ? AND owner = ?", (done, task_id, g.visitor)
    ))


@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    return finish_change(get_db().execute(
        "DELETE FROM tasks WHERE id = ? AND owner = ?", (task_id, g.visitor)
    ))


# ---------- Quiz history ----------

def read_quiz(data):
    """Check a finished quiz and return its questions and the score."""
    questions, answers = data.get("questions"), data.get("answers")
    if (
        not isinstance(questions, list)
        or not 1 <= len(questions) <= 10
        or not all(ai.is_good_question(question) for question in questions)
    ):
        raise BadInput("The quiz questions are not valid.")
    if (
        not isinstance(answers, list)
        or len(answers) != len(questions)
        or not all(type(answer) is int and 0 <= answer <= 3 for answer in answers)
    ):
        raise BadInput("Please answer every question.")

    # Keep only the fields we know, and nothing extra the browser sent.
    fields = ("question", "options", "answer_index", "explanation")
    questions = [{field: question[field] for field in fields} for question in questions]
    score = sum(q["answer_index"] == answer for q, answer in zip(questions, answers))
    return questions, score


@app.get("/api/quizzes")
def list_quizzes():
    # The newest 20 results. The questions are left out to keep this small.
    rows = get_db().execute(
        "SELECT id, topic, score, total, taken_at AS takenAt FROM quizzes "
        "WHERE owner = ? ORDER BY id DESC LIMIT 20", (g.visitor,)
    )
    return jsonify([dict(row) for row in rows])


@app.post("/api/quizzes")
def add_quiz():
    data = read_json()
    topic = read_text(data, "topic", 300)
    questions, score = read_quiz(data)
    taken_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    get_db().execute(
        "INSERT INTO quizzes (owner, topic, score, total, questions, taken_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (g.visitor, topic, score, len(questions), json.dumps(questions), taken_at),
    )
    get_db().commit()
    return jsonify(score=score, total=len(questions)), 201


@app.get("/api/quizzes/<int:quiz_id>")
def get_quiz(quiz_id):
    row = get_db().execute(
        "SELECT topic, questions FROM quizzes WHERE id = ? AND owner = ?", (quiz_id, g.visitor)
    ).fetchone()
    if row is None:
        return jsonify(error="Not found."), 404
    return jsonify(topic=row["topic"], questions=json.loads(row["questions"]))


@app.delete("/api/quizzes/<int:quiz_id>")
def delete_quiz(quiz_id):
    return finish_change(get_db().execute(
        "DELETE FROM quizzes WHERE id = ? AND owner = ?", (quiz_id, g.visitor)
    ))


# ---------- AI ----------

def count_ai_request():
    """Stop when the whole site has used today's AI requests.

    Without this, one visitor could use up the free AI limit for everyone.
    """
    if not ai.is_ready():
        return  # ai.py will explain that the key is missing
    db = get_db()
    today = date.today().isoformat()
    # Add 1 to today's row, or create it with 1 if it is not there yet.
    db.execute(
        "INSERT INTO ai_usage (day, requests) VALUES (?, 1) "
        "ON CONFLICT(day) DO UPDATE SET requests = requests + 1", (today,)
    )
    used = db.execute("SELECT requests FROM ai_usage WHERE day = ?", (today,)).fetchone()[0]
    db.commit()
    if used > int(os.environ.get("AI_DAILY_LIMIT") or 100):
        raise ai.AIError("StudyMate has used all its AI requests for today. Come back tomorrow!", 429)


@app.post("/api/ai/explain")
def ai_explain():
    topic = read_text(read_json(), "topic", 300)
    count_ai_request()
    return jsonify(ai.explain(topic))


@app.post("/api/ai/quiz")
def ai_quiz():
    data = read_json()
    topic, count = read_text(data, "topic", 300), read_count(data)
    count_ai_request()
    return jsonify(ai.make_quiz(topic, count))


@app.post("/api/ai/flashcards")
def ai_flashcards():
    data = read_json()
    topic, count = read_text(data, "topic", 300), read_count(data)
    count_ai_request()
    cards = [save_card(c["question"], c["answer"]) for c in ai.make_flashcards(topic, count)]
    get_db().commit()
    return jsonify(cards), 201


# True only for "python app.py". The hosting site imports this file instead
# and starts the server its own way.
if __name__ == "__main__":
    # debug=True restarts the server when you save a file. The debugger can
    # run code, so it must only be used on your own computer.
    app.run(host="127.0.0.1", port=5000, debug=True)
