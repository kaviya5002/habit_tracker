# FlowAI — AI Productivity Tracker

A full-stack productivity web app with AI chatbot, task management, habit tracking, and analytics.

## Stack
- **Backend**: Python / Flask, JWT auth, werkzeug password hashing
- **Frontend**: Vanilla JS (modular), CSS3 (glassmorphism, animations)
- **Storage**: Local JSON files (zero external DB)
- **AI**: OpenAI GPT-3.5 (falls back to smart mock responses)

---

## Project Screenshots
### Dashboard

The central productivity hub providing an overview of tasks, habits, completion rates, and productivity insights in a single view.

<img width="1918" height="902" alt="Screenshot 2026-06-21 121029" src="https://github.com/user-attachments/assets/a33af8bf-ab69-497b-a61d-be7e9daddd42" />

---

### Task Management

Create, update, organize, filter, and track tasks efficiently to maintain a structured workflow and improve daily productivity.

<img width="1918" height="727" alt="Screenshot 2026-06-21 121048" src="https://github.com/user-attachments/assets/38adaabb-fb44-447d-8759-a8b41a3875e3" />

---

### Habit Tracker

Monitor daily habits, maintain consistency through streak tracking, and build long-term positive routines.

<img width="1918" height="815" alt="Screenshot 2026-06-21 121100" src="https://github.com/user-attachments/assets/40c19fd1-25da-44bd-9d9f-037408b189c8" />

---

### Analytics & Reports

Visual reports and productivity analytics that help users understand performance trends and identify areas for improvement.

<img width="1888" height="903" alt="Screenshot 2026-06-21 121127" src="https://github.com/user-attachments/assets/65b1a9ce-d2f1-4a53-8b3c-2a87631579b6" />

---

AI Productivity Assistant

An intelligent AI-powered assistant that provides guidance, productivity suggestions, task planning support, and answers user queries.

<img width="1900" height="887" alt="Screenshot 2026-06-21 121207" src="https://github.com/user-attachments/assets/80ca306a-7be5-4d37-9a8d-c346adbc9f23" />

---

## Quick Start

### 1. Clone / open the project
```
cd tracker
```

### 2. Run setup (Windows)
```bat
setup.bat
```
This creates a venv, installs deps, and seeds the demo user.

### 3. Manual setup (any OS)
```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python seed_demo.py
python run.py
```

### 4. Open the app
```
http://localhost:5000
```

**Demo credentials**: `test@demo.com` / `password123`

---

## Optional: Enable real AI responses

Create a `.env` file:
```
OPENAI_API_KEY=sk-your-key-here
SECRET_KEY=your-random-secret
```

Without an API key the app uses built-in smart mock responses — fully functional.

---

## Project Structure

```
tracker/
├── run.py                  # Entry point
├── config.py               # All configuration
├── requirements.txt
├── seed_demo.py            # Seeds demo user
├── setup.bat               # Windows one-click setup
├── data/                   # Auto-created JSON storage
│   ├── users.json
│   ├── tasks.json
│   ├── habits.json
│   ├── chats.json
│   └── rate_limits.json
└── app/
    ├── __init__.py         # Flask factory + security headers
    ├── auth.py             # JWT, werkzeug hashing, rate limiting, validation
    ├── storage.py          # Atomic JSON read/write
    ├── blueprints/
    │   ├── auth_bp.py      # /api/auth — signup, login, logout, me, change-password
    │   ├── tasks_bp.py     # /api/tasks — CRUD
    │   ├── habits_bp.py    # /api/habits — CRUD + check-in
    │   ├── chatbot_bp.py   # /api/chat — AI responses + history
    │   └── reports_bp.py   # /api/reports/summary — analytics
    ├── templates/
    │   └── index.html      # Single-page app shell
    └── static/
        ├── css/
        │   ├── main.css        # Design system, variables, animations
        │   ├── auth.css        # Login/signup pages
        │   ├── dashboard.css   # App layout, tasks, habits, reports
        │   └── chat.css        # Chatbot interface
        └── js/
            ├── chart.umd.min.js  # Chart.js (local, no CDN)
            ├── api.js            # Fetch wrapper with JWT injection
            ├── auth.js           # Auth forms, validation, password strength
            ├── tasks.js          # Task CRUD + filtering
            ├── habits.js         # Habit tracking + streaks
            ├── reports.js        # Charts + analytics
            ├── chat.js           # Chatbot UI + typing animation
            └── app.js            # Main orchestrator, routing, theme, toasts
```

---

## API Reference

| Method | Endpoint                    | Auth | Description              |
|--------|-----------------------------|------|--------------------------|
| POST   | /api/auth/signup            | —    | Register new user        |
| POST   | /api/auth/login             | —    | Login, returns JWT       |
| POST   | /api/auth/logout            | —    | Clear session            |
| GET    | /api/auth/me                | JWT  | Get current user         |
| POST   | /api/auth/change-password   | JWT  | Change password          |
| GET    | /api/tasks/                 | JWT  | List user tasks          |
| POST   | /api/tasks/                 | JWT  | Create task              |
| PUT    | /api/tasks/:id              | JWT  | Update task              |
| DELETE | /api/tasks/:id              | JWT  | Delete task              |
| GET    | /api/habits/                | JWT  | List habits              |
| POST   | /api/habits/                | JWT  | Create habit             |
| POST   | /api/habits/:id/check       | JWT  | Mark habit done today    |
| DELETE | /api/habits/:id             | JWT  | Delete habit             |
| POST   | /api/chat/                  | JWT  | Send message to AI       |
| GET    | /api/chat/history           | JWT  | Get chat history         |
| GET    | /api/reports/summary        | JWT  | Get analytics summary    |

---

## Security Features
- Passwords hashed with `werkzeug` PBKDF2-SHA256 (16-byte salt)
- JWT tokens (7-day expiry, HS256)
- Flask sessions (HttpOnly, SameSite=Lax)
- Rate limiting: 5 failed logins → 5-minute lockout per IP
- Generic error messages (no user enumeration)
- Atomic JSON writes (no data corruption on crash)
- Security headers: X-Content-Type-Options, X-Frame-Options, Referrer-Policy
- No external CDN scripts (Chart.js served locally)
