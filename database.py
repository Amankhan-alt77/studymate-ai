"""Everything about the SQLite database.

SQLite is a database that lives in one file (studymate.db).
The "?" marks in our SQL are placeholders. SQLite puts the values in
safely, so nobody can type SQL into a form and damage the database.
"""

import sqlite3

from flask import current_app, g

# "owner" is the random id of the browser that made the row (see app.py).
# ON DELETE CASCADE  = deleting a subject also deletes its topics.
# ON DELETE SET NULL = deleting a subject keeps its tasks, with no subject.
SCHEMA = """
CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    title TEXT NOT NULL,
    subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
    deadline TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS quizzes (
    id INTEGER PRIMARY KEY,
    owner TEXT NOT NULL,
    topic TEXT NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    questions TEXT NOT NULL,  -- the list of questions, saved as JSON text
    taken_at TEXT NOT NULL    -- UTC (world time), e.g. 2027-01-15T09:30:00+00:00
);
CREATE TABLE IF NOT EXISTS ai_usage (
    day TEXT PRIMARY KEY,
    requests INTEGER NOT NULL
);
"""


def get_db():
    """Open the database once per request and reuse the connection."""
    if "db" not in g:
        g.db = sqlite3.connect(current_app.config["DATABASE"])
        g.db.row_factory = sqlite3.Row  # lets us write row["name"]
        g.db.execute("PRAGMA foreign_keys = ON")  # turns on the ON DELETE rules
    return g.db


def close_db(error=None):
    """Flask calls this at the end of every request."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    """Create the tables if they do not exist yet."""
    get_db().executescript(SCHEMA)
