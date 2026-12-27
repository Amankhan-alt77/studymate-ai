# StudyMate AI

A web app that helps university students understand hard topics, test themselves, and stay organized.

## Features

- **AI Explain**: type a topic and get a simple explanation, an example, and key points
- **Quizzes**: AI writes a multiple-choice quiz, then checks your answers and explains them. Results are saved, so you can try a quiz again or practice only the questions you got wrong
- **Dashboard**: tasks left, topics done, flashcards, your last quiz score, and what is due soon
- **Flashcards**: write your own cards or let AI make them, then click to flip
- **Study Organizer**: subjects, topics, and tasks with deadlines

## Built with

HTML, CSS, JavaScript, Python (Flask), SQLite, and the Google Gemini API.

## Run it on your computer (Windows)

You need [Python](https://www.python.org/downloads/) and [Git](https://git-scm.com/downloads). In PowerShell:

```powershell
git clone https://github.com/Amankhan-alt77/studymate-ai.git
cd studymate-ai
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Get a free key from [Google AI Studio](https://aistudio.google.com/apikey) and paste it after `GEMINI_API_KEY=` in `.env`. Then start the app:

```powershell
.venv\Scripts\python app.py
```

Open http://127.0.0.1:5000. Press `Ctrl+C` in the terminal to stop the app. Flashcards and the organizer also work without a key.

Run the tests:

```powershell
.venv\Scripts\python -m pytest
```

## How it works

```text
Browser (frontend/)  --fetch + JSON-->  Flask (app.py)  -->  SQLite (database.py)
                                                        -->  Gemini AI (ai.py)
```

| File | Job |
| --- | --- |
| `frontend/` | The pages, styles, and browser code. The only public folder. |
| `app.py` | The server: receives requests, checks input, sends answers |
| `database.py` | Creates and opens the database |
| `ai.py` | Sends prompts to the AI and checks its answers |
| `tests/` | Automatic tests, using a fake AI |

## Privacy and security

- The API key stays in `.env` on the server. It is never sent to the browser or GitHub.
- There are no accounts. A random id in a cookie keeps each browser's data separate, so clearing cookies means losing access to your saved data.
- Topics you type are sent to Google Gemini. On its free plan, Google may use them to improve its products, so don't type personal information.
- A daily limit stops visitors from using up the free AI requests.

## Put it online for free (PythonAnywhere)

1. Create a free Beginner account at [pythonanywhere.com](https://www.pythonanywhere.com/).
2. Open a **Bash** console and run:

   ```bash
   git clone https://github.com/Amankhan-alt77/studymate-ai.git
   mkvirtualenv --python=/usr/bin/python3.13 studymate
   pip install -r studymate-ai/requirements.txt
   cp studymate-ai/.env.example studymate-ai/.env
   ```

3. On the **Files** page, open `studymate-ai/.env`, add your key, and save.
4. On the **Web** page, choose **Add a new web app**, then **Manual configuration**, then **Python 3.13**.
5. In the **Virtualenv** section, enter `studymate`.
6. Open the **WSGI configuration file** link, replace everything in it with this (use your own username), and save:

   ```python
   import sys
   sys.path.insert(0, "/home/YOUR_USERNAME/studymate-ai")
   from app import app as application
   ```

7. Click **Reload**, then open `https://YOUR_USERNAME.pythonanywhere.com`.

Free sites expire after one month unless you renew them on the **Web** page.
