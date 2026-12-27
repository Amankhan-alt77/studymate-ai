"""Automatic tests. Run them with:  python -m pytest

They use a temporary database and a fake AI, so they are free to run
and never touch your real data.
"""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))  # so we can import app.py

import ai
from app import app
from database import init_db


@pytest.fixture(autouse=True)
def fresh_start(tmp_path, monkeypatch):
    """Runs before every test: empty database, fake key."""
    app.config["DATABASE"] = str(tmp_path / "test.db")
    with app.app_context():
        init_db()
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key-for-tests")
    monkeypatch.setenv("AI_DAILY_LIMIT", "100")


@pytest.fixture
def client():
    """A pretend browser."""
    return app.test_client()


def fake_gemini(monkeypatch, answer, status=200):
    """Replace the real AI. Returns a list of the requests we sent."""
    sent = []

    class FakeResponse:
        status_code = status
        text = "fake"

        def json(self):
            return {"candidates": [{"content": {"parts": [
                {"text": "thinking...", "thought": True},
                {"text": answer if isinstance(answer, str) else json.dumps(answer)},
            ]}}]}

    def fake_post(url, **kwargs):
        sent.append(kwargs)
        return FakeResponse()

    monkeypatch.setattr(ai.requests, "post", fake_post)
    return sent


# ---------- Pages and secrets ----------

@pytest.mark.parametrize("page", [
    "/", "/dashboard.html", "/explain.html", "/quiz.html", "/flashcards.html", "/organizer.html",
])
def test_pages_open(client, page):
    assert client.get(page).status_code == 200


@pytest.mark.parametrize("path", ["/.env", "/app.py", "/studymate.db", "/../.env", "/%2e%2e/app.py"])
def test_private_files_are_not_public(client, path):
    assert client.get(path).status_code == 404


# ---------- Flashcards ----------

def test_card_add_list_delete(client):
    card = client.post("/api/cards", json={"question": " Q ", "answer": "A"}).get_json()
    assert client.get("/api/cards").get_json() == [{"id": card["id"], "question": "Q", "answer": "A"}]
    assert client.delete(f"/api/cards/{card['id']}").status_code == 200
    assert client.get("/api/cards").get_json() == []


@pytest.mark.parametrize("body", [
    {}, {"question": "  ", "answer": "A"}, {"question": 5, "answer": "A"},
    {"question": "x" * 501, "answer": "A"}, [],
])
def test_bad_cards_are_refused(client, body):
    response = client.post("/api/cards", json=body)
    assert response.status_code == 400
    assert response.get_json()["error"]


def test_visitors_cannot_touch_each_others_data(client):
    other = app.test_client()
    card = client.post("/api/cards", json={"question": "Q", "answer": "A"}).get_json()
    client.post("/api/subjects", json={"name": "Math"})
    subject = client.get("/api/organizer").get_json()["subjects"][0]
    client.post(f"/api/subjects/{subject['id']}/topics", json={"name": "Limits"})
    topic = client.get("/api/organizer").get_json()["subjects"][0]["topics"][0]

    assert other.get("/api/cards").get_json() == []
    assert other.get("/api/organizer").get_json() == {"subjects": [], "tasks": []}
    assert other.delete(f"/api/cards/{card['id']}").status_code == 404
    assert other.delete(f"/api/subjects/{subject['id']}").status_code == 404
    assert other.patch(f"/api/topics/{topic['id']}", json={"done": True}).status_code == 404
    assert other.delete(f"/api/topics/{topic['id']}").status_code == 404
    assert other.post(f"/api/subjects/{subject['id']}/topics", json={"name": "x"}).status_code == 400
    other.delete("/api/cards")
    assert len(client.get("/api/cards").get_json()) == 1


# ---------- Organizer ----------

def test_organizer(client):
    client.post("/api/subjects", json={"name": "Math"})
    subject_id = client.get("/api/organizer").get_json()["subjects"][0]["id"]
    client.post(f"/api/subjects/{subject_id}/topics", json={"name": "Limits"})
    client.post("/api/tasks", json={"title": "HW", "subjectId": subject_id, "deadline": "2027-01-15"})

    data = client.get("/api/organizer").get_json()
    task, topic = data["tasks"][0], data["subjects"][0]["topics"][0]
    assert task["subjectId"] == subject_id and task["done"] is False
    client.patch(f"/api/tasks/{task['id']}", json={"done": True})
    client.patch(f"/api/topics/{topic['id']}", json={"done": True})
    data = client.get("/api/organizer").get_json()
    assert data["tasks"][0]["done"] is True
    assert data["subjects"][0]["topics"][0]["done"] is True

    # Deleting a subject keeps its tasks.
    client.delete(f"/api/subjects/{subject_id}")
    data = client.get("/api/organizer").get_json()
    assert data["subjects"] == []
    assert data["tasks"][0]["subjectId"] is None
    assert client.delete(f"/api/tasks/{task['id']}").status_code == 200


@pytest.mark.parametrize("extra", [
    {"deadline": "2027-02-31"}, {"deadline": "soon"}, {},
    {"deadline": "2027-01-15", "subjectId": 999}, {"deadline": "2027-01-15", "subjectId": "1"},
])
def test_bad_tasks_are_refused(client, extra):
    assert client.post("/api/tasks", json={"title": "HW", **extra}).status_code == 400


# ---------- AI ----------

GOOD_QUESTION = {"question": "2+2?", "options": ["1", "2", "3", "4"], "answer_index": 3, "explanation": "Add."}


def test_explain(client, monkeypatch):
    answer = {"explanation": "E", "example": "X", "key_points": ["a", "b"]}
    sent = fake_gemini(monkeypatch, answer)
    assert client.post("/api/ai/explain", json={"topic": "Recursion"}).get_json() == answer
    assert "Recursion" in sent[0]["json"]["contents"][0]["parts"][0]["text"]


def test_quiz_drops_broken_questions(client, monkeypatch):
    broken = {**GOOD_QUESTION, "answer_index": 7}
    fake_gemini(monkeypatch, [broken, GOOD_QUESTION])
    assert client.post("/api/ai/quiz", json={"topic": "Math", "count": 5}).get_json() == [GOOD_QUESTION]


def test_ai_flashcards_are_saved(client, monkeypatch):
    fake_gemini(monkeypatch, [{"question": "Q1", "answer": "A1"}, {"question": "Q2", "answer": "A2"}])
    assert client.post("/api/ai/flashcards", json={"topic": "Math", "count": 2}).status_code == 201
    assert len(client.get("/api/cards").get_json()) == 2


@pytest.mark.parametrize("answer", ["not json", [], {}, "null", [1, 2]])
def test_unusable_ai_answers_give_a_clear_error(client, monkeypatch, answer):
    fake_gemini(monkeypatch, answer)
    for tool in ("explain", "quiz", "flashcards"):
        response = client.post(f"/api/ai/{tool}", json={"topic": "Math"})
        assert response.status_code == 502
        assert response.get_json()["error"]


def test_ai_rate_limit_and_timeout(client, monkeypatch):
    fake_gemini(monkeypatch, {}, status=429)
    assert client.post("/api/ai/explain", json={"topic": "Math"}).status_code == 429

    def too_slow(*args, **kwargs):
        raise ai.requests.Timeout

    monkeypatch.setattr(ai.requests, "post", too_slow)
    assert client.post("/api/ai/explain", json={"topic": "Math"}).status_code == 504


def test_missing_key(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    assert client.get("/api/status").get_json()["ai_ready"] is False
    assert client.post("/api/ai/explain", json={"topic": "Math"}).status_code == 503


def test_daily_limit(client, monkeypatch):
    monkeypatch.setenv("AI_DAILY_LIMIT", "1")
    sent = fake_gemini(monkeypatch, [GOOD_QUESTION])
    assert client.post("/api/ai/quiz", json={"topic": "Math"}).status_code == 200
    assert client.post("/api/ai/quiz", json={"topic": "Math"}).status_code == 429
    assert len(sent) == 1  # the second request never reached the AI


# ---------- Quiz history ----------

def test_quiz_history(client):
    other = app.test_client()
    body = {"topic": "Math", "questions": [GOOD_QUESTION, GOOD_QUESTION], "answers": [3, 0]}
    assert client.post("/api/quizzes", json=body).get_json() == {"score": 1, "total": 2}
    client.post("/api/quizzes", json={**body, "topic": "Newer"})

    results = client.get("/api/quizzes").get_json()
    assert [result["topic"] for result in results] == ["Newer", "Math"]
    url = f"/api/quizzes/{results[1]['id']}"
    assert client.get(url).get_json() == {"topic": "Math", "questions": [GOOD_QUESTION] * 2}

    # Another visitor cannot see or delete it.
    assert other.get("/api/quizzes").get_json() == []
    assert other.get(url).status_code == 404
    assert other.delete(url).status_code == 404

    assert client.delete(url).status_code == 200
    assert client.get(url).status_code == 404


@pytest.mark.parametrize("change", [
    {"topic": ""}, {"questions": []}, {"questions": "x"}, {"questions": [{"question": "?"}]},
    {"questions": [GOOD_QUESTION] * 11, "answers": [3] * 11},
    {"answers": []}, {"answers": [4]}, {"answers": ["3"]}, {"answers": None},
])
def test_bad_quiz_results_are_refused(client, change):
    body = {"topic": "Math", "questions": [GOOD_QUESTION], "answers": [3], **change}
    assert client.post("/api/quizzes", json=body).status_code == 400


@pytest.mark.parametrize("count", [0, 11, "5", True])
def test_bad_count(client, count):
    assert client.post("/api/ai/quiz", json={"topic": "Math", "count": count}).status_code == 400
