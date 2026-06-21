from flask import Blueprint, request, jsonify, current_app
from app.storage import read_json, write_json
from app.auth import login_required
from datetime import datetime, timezone, timedelta
import uuid

bp = Blueprint("habits", __name__, url_prefix="/api/habits")

def _today():
    return datetime.now(timezone.utc).date().isoformat()

def _recalc_streak(completions: list) -> int:
    """Recalculate streak from sorted completion dates (gap-aware)."""
    if not completions:
        return 0
    dates  = sorted(set(completions), reverse=True)
    today  = datetime.now(timezone.utc).date()
    streak = 0
    cursor = today
    for d in dates:
        day = datetime.fromisoformat(d).date()
        if day == cursor or day == cursor - timedelta(days=1):
            streak += 1
            cursor  = day - timedelta(days=1)
        elif day < cursor:
            break
    return streak

def _heatmap(completions: list) -> list:
    """Return last 28 days as [{date, done}]."""
    today  = datetime.now(timezone.utc).date()
    done   = set(completions)
    return [
        {"date": (today - timedelta(days=i)).isoformat(),
         "done": (today - timedelta(days=i)).isoformat() in done}
        for i in range(27, -1, -1)
    ]

# ── List ──────────────────────────────────────────────────────
@bp.get("/")
@login_required
def get_habits():
    habits = read_json(current_app.config["HABITS_FILE"])
    result = []
    for h in habits.values():
        if h["user_id"] != request.user_id:
            continue
        h["heatmap"] = _heatmap(h.get("completions", []))
        result.append(h)
    return jsonify(result)

# ── Create ────────────────────────────────────────────────────
@bp.post("/")
@login_required
def create_habit():
    data = request.get_json(silent=True) or {}
    name = data.get("name", "").strip()
    if not name:
        return jsonify({"error": "Name required"}), 400
    if len(name) > 100:
        return jsonify({"error": "Name too long"}), 400

    habits = read_json(current_app.config["HABITS_FILE"])
    hid    = str(uuid.uuid4())
    habit  = {
        "id":          hid,
        "user_id":     request.user_id,
        "name":        name,
        "frequency":   data.get("frequency", "daily"),
        "color":       data.get("color", "#6366f1"),
        "streak":      0,
        "completions": [],
        "created_at":  datetime.now(timezone.utc).isoformat(),
    }
    habits[hid] = habit
    write_json(current_app.config["HABITS_FILE"], habits)
    habit["heatmap"] = _heatmap([])
    return jsonify(habit), 201

# ── Check in (toggle today) ───────────────────────────────────
@bp.post("/<hid>/check")
@login_required
def check_habit(hid):
    habits = read_json(current_app.config["HABITS_FILE"])
    if hid not in habits or habits[hid]["user_id"] != request.user_id:
        return jsonify({"error": "Not found"}), 404

    today       = _today()
    completions = habits[hid].get("completions", [])

    if today in completions:
        completions.remove(today)          # uncheck
    else:
        completions.append(today)          # check

    habits[hid]["completions"] = completions
    habits[hid]["streak"]      = _recalc_streak(completions)
    write_json(current_app.config["HABITS_FILE"], habits)

    result = dict(habits[hid])
    result["heatmap"] = _heatmap(completions)
    return jsonify(result)

# ── Delete ────────────────────────────────────────────────────
@bp.delete("/<hid>")
@login_required
def delete_habit(hid):
    habits = read_json(current_app.config["HABITS_FILE"])
    if hid not in habits or habits[hid]["user_id"] != request.user_id:
        return jsonify({"error": "Not found"}), 404
    del habits[hid]
    write_json(current_app.config["HABITS_FILE"], habits)
    return jsonify({"ok": True})
