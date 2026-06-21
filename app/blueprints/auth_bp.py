import uuid
from flask import Blueprint, request, jsonify, current_app, session
from app.storage import read_json, write_json
from app.auth import (
    hash_password, check_password, generate_token,
    validate_signup, validate_login,
    check_rate_limit, record_failed_attempt, clear_rate_limit
)

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

def _client_ip():
    return request.headers.get("X-Forwarded-For", request.remote_addr or "unknown").split(",")[0].strip()

def _safe_user(user: dict) -> dict:
    """Strip password before returning user data."""
    return {k: v for k, v in user.items() if k != "password"}

# ── Signup ────────────────────────────────────────────────────────────────────

@bp.post("/signup")
def signup():
    data = request.get_json(silent=True) or {}
    name     = data.get("name", "").strip()
    email    = data.get("email", "").strip().lower()
    password = data.get("password", "")

    errors = validate_signup(name, email, password)
    if errors:
        return jsonify({"error": "Validation failed", "fields": errors}), 422

    users = read_json(current_app.config["USERS_FILE"])
    if any(u["email"] == email for u in users.values()):
        return jsonify({"error": "Email already registered", "fields": {"email": "This email is already in use."}}), 409

    uid = str(uuid.uuid4())
    users[uid] = {
        "id": uid,
        "name": name,
        "email": email,
        "password": hash_password(password),
        "created_at": __import__("datetime").datetime.utcnow().isoformat()
    }
    write_json(current_app.config["USERS_FILE"], users)

    # Start session
    session.permanent = True
    session["user_id"] = uid

    token = generate_token(uid)
    return jsonify({"token": token, "user": _safe_user(users[uid])}), 201

# ── Login ─────────────────────────────────────────────────────────────────────

@bp.post("/login")
def login():
    ip = _client_ip()
    blocked, wait = check_rate_limit(ip)
    if blocked:
        return jsonify({"error": f"Too many failed attempts. Try again in {wait}s."}), 429

    data = request.get_json(silent=True) or {}
    email    = data.get("email", "").strip().lower()
    password = data.get("password", "")

    errors = validate_login(email, password)
    if errors:
        return jsonify({"error": "Validation failed", "fields": errors}), 422

    users = read_json(current_app.config["USERS_FILE"])
    user  = next((u for u in users.values() if u["email"] == email), None)

    if not user or not check_password(password, user["password"]):
        record_failed_attempt(ip)
        # Generic message prevents user enumeration
        return jsonify({"error": "Invalid email or password."}), 401

    clear_rate_limit(ip)

    # Start session
    session.permanent = True
    session["user_id"] = user["id"]

    token = generate_token(user["id"])
    return jsonify({"token": token, "user": _safe_user(user)})

# ── Logout ────────────────────────────────────────────────────────────────────

@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})

# ── Current user ──────────────────────────────────────────────────────────────

@bp.get("/me")
def me():
    from app.auth import _resolve_user_id
    uid = _resolve_user_id()
    if not uid:
        return jsonify({"error": "Not authenticated"}), 401
    users = read_json(current_app.config["USERS_FILE"])
    if uid not in users:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": _safe_user(users[uid])})

# ── Change password ───────────────────────────────────────────────────────────

@bp.post("/change-password")
def change_password():
    from app.auth import login_required, _resolve_user_id
    uid = _resolve_user_id()
    if not uid:
        return jsonify({"error": "Not authenticated"}), 401

    data         = request.get_json(silent=True) or {}
    current_pw   = data.get("current_password", "")
    new_pw       = data.get("new_password", "")

    if not current_pw or not new_pw:
        return jsonify({"error": "Both current and new password are required."}), 400
    if len(new_pw) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400

    users = read_json(current_app.config["USERS_FILE"])
    if uid not in users:
        return jsonify({"error": "User not found"}), 404

    if not check_password(current_pw, users[uid]["password"]):
        return jsonify({"error": "Current password is incorrect."}), 401

    users[uid]["password"] = hash_password(new_pw)
    write_json(current_app.config["USERS_FILE"], users)
    return jsonify({"ok": True, "message": "Password updated successfully."})
