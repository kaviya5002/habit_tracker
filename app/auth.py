import re
import jwt
from datetime import datetime, timezone
from functools import wraps
from flask import request, jsonify, current_app, session, g
from werkzeug.security import generate_password_hash, check_password_hash
from app.storage import read_json, write_json

# ── Password helpers (werkzeug) ──────────────────────────────────────────────

def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256", salt_length=16)

def check_password(password: str, hashed: str) -> bool:
    return check_password_hash(hashed, password)

# ── Input validation ─────────────────────────────────────────────────────────

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

def validate_signup(name, email, password):
    errors = {}
    if not name or len(name.strip()) < 2:
        errors["name"] = "Name must be at least 2 characters."
    if not email or not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address."
    if not password or len(password) < 6:
        errors["password"] = "Password must be at least 6 characters."
    elif not re.search(r"[A-Za-z]", password) or not re.search(r"[0-9]", password):
        errors["password"] = "Password must contain letters and numbers."
    return errors

def validate_login(email, password):
    errors = {}
    if not email or not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address."
    if not password:
        errors["password"] = "Password is required."
    return errors

# ── Rate limiting (in-memory + persisted) ────────────────────────────────────

def _get_rate_data():
    return read_json(current_app.config["RATE_FILE"])

def _save_rate_data(data):
    write_json(current_app.config["RATE_FILE"], data)

def check_rate_limit(ip: str) -> tuple[bool, int]:
    """Returns (is_blocked, seconds_remaining). Cleans up expired entries."""
    data = _get_rate_data()
    now = datetime.now(timezone.utc).timestamp()
    entry = data.get(ip, {"attempts": 0, "locked_until": 0})

    if entry["locked_until"] > now:
        return True, int(entry["locked_until"] - now)

    # Reset if lockout expired
    if entry["locked_until"] and entry["locked_until"] <= now:
        entry = {"attempts": 0, "locked_until": 0}
        data[ip] = entry
        _save_rate_data(data)

    return False, 0

def record_failed_attempt(ip: str):
    data = _get_rate_data()
    now = datetime.now(timezone.utc).timestamp()
    entry = data.get(ip, {"attempts": 0, "locked_until": 0})
    entry["attempts"] += 1
    max_attempts = current_app.config["LOGIN_MAX_ATTEMPTS"]
    lockout = current_app.config["LOGIN_LOCKOUT_SECONDS"]
    if entry["attempts"] >= max_attempts:
        entry["locked_until"] = now + lockout
        entry["attempts"] = 0
    data[ip] = entry
    _save_rate_data(data)

def clear_rate_limit(ip: str):
    data = _get_rate_data()
    data.pop(ip, None)
    _save_rate_data(data)

# ── JWT helpers ───────────────────────────────────────────────────────────────

def generate_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + current_app.config["JWT_EXPIRY"]
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")

def decode_token(token: str) -> dict:
    return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])

# ── Auth decorators ───────────────────────────────────────────────────────────

def _resolve_user_id() -> str | None:
    """Try JWT header first, then Flask session."""
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        try:
            payload = decode_token(auth.split(" ")[1])
            return payload["sub"]
        except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
            return None
    return session.get("user_id")

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        uid = _resolve_user_id()
        if not uid:
            return jsonify({"error": "Authentication required"}), 401
        users = read_json(current_app.config["USERS_FILE"])
        if uid not in users:
            return jsonify({"error": "User not found"}), 401
        request.user_id = uid
        return f(*args, **kwargs)
    return decorated
