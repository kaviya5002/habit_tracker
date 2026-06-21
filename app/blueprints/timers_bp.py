from flask import Blueprint, request, jsonify, current_app
from app.storage import read_json, write_json
from app.auth import login_required
from datetime import datetime, timezone, timedelta
import uuid

bp = Blueprint("timers", __name__, url_prefix="/api/timers")

def _now_iso():
    return datetime.now(timezone.utc).isoformat()

def _today():
    return datetime.now(timezone.utc).date().isoformat()

def _user_sessions(data, uid):
    return data.get(uid, [])

# ── Log a completed session (start + duration from client) ───
@bp.post("/log")
@login_required
def log_session():
    data     = request.get_json(silent=True) or {}
    label    = data.get("label", "Focus session").strip() or "Focus session"
    duration = int(data.get("duration", 0))   # seconds
    if duration <= 0:
        return jsonify({"error": "Duration must be positive"}), 400
    if duration > 86400:
        return jsonify({"error": "Duration too large"}), 400

    timers = read_json(current_app.config["TIMERS_FILE"])
    uid    = request.user_id
    entry  = {
        "id":       str(uuid.uuid4()),
        "label":    label[:80],
        "duration": duration,
        "date":     _today(),
        "logged_at": _now_iso(),
    }
    sessions = _user_sessions(timers, uid)
    sessions.append(entry)
    timers[uid] = sessions[-500:]          # keep last 500 sessions
    write_json(current_app.config["TIMERS_FILE"], timers)
    return jsonify(entry), 201

# ── Get all sessions (last 100) ───────────────────────────────
@bp.get("/")
@login_required
def get_sessions():
    timers = read_json(current_app.config["TIMERS_FILE"])
    return jsonify(_user_sessions(timers, request.user_id)[-100:])

# ── Delete a session ──────────────────────────────────────────
@bp.delete("/<sid>")
@login_required
def delete_session(sid):
    timers   = read_json(current_app.config["TIMERS_FILE"])
    uid      = request.user_id
    sessions = _user_sessions(timers, uid)
    new_list = [s for s in sessions if s["id"] != sid]
    if len(new_list) == len(sessions):
        return jsonify({"error": "Not found"}), 404
    timers[uid] = new_list
    write_json(current_app.config["TIMERS_FILE"], timers)
    return jsonify({"ok": True})

# ── Daily + weekly summary ────────────────────────────────────
@bp.get("/summary")
@login_required
def summary():
    timers   = read_json(current_app.config["TIMERS_FILE"])
    sessions = _user_sessions(timers, request.user_id)
    today    = _today()
    now      = datetime.now(timezone.utc)

    today_secs  = sum(s["duration"] for s in sessions if s["date"] == today)
    week_start  = (now - timedelta(days=6)).date().isoformat()
    week_secs   = sum(s["duration"] for s in sessions if s["date"] >= week_start)
    total_secs  = sum(s["duration"] for s in sessions)

    # Per-day breakdown for last 7 days
    daily = {}
    for i in range(6, -1, -1):
        day = (now - timedelta(days=i)).date().isoformat()
        daily[day] = sum(s["duration"] for s in sessions if s["date"] == day)

    return jsonify({
        "today_seconds":  today_secs,
        "week_seconds":   week_secs,
        "total_seconds":  total_secs,
        "today_sessions": sum(1 for s in sessions if s["date"] == today),
        "daily_breakdown": [{"date": d, "seconds": v} for d, v in daily.items()],
    })
