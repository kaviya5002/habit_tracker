import os
from datetime import timedelta

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key-change-in-production")

    # JWT
    JWT_EXPIRY = timedelta(days=7)

    # Flask session
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("FLASK_ENV") == "production"
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    # Rate limiting: max login attempts per IP before lockout
    LOGIN_MAX_ATTEMPTS = 5
    LOGIN_LOCKOUT_SECONDS = 300  # 5 minutes

    # Data storage
    DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
    USERS_FILE = os.path.join(DATA_DIR, "users.json")
    TASKS_FILE = os.path.join(DATA_DIR, "tasks.json")
    HABITS_FILE = os.path.join(DATA_DIR, "habits.json")
    CHAT_FILE = os.path.join(DATA_DIR, "chats.json")
    RATE_FILE = os.path.join(DATA_DIR, "rate_limits.json")

    TIMERS_FILE        = os.path.join(DATA_DIR, "timers.json")
    MOOD_FILE          = os.path.join(DATA_DIR, "mood.json")
    GAMIFICATION_FILE  = os.path.join(DATA_DIR, "gamification.json")
    OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
