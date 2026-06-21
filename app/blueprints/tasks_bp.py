from flask import Blueprint, request, jsonify, current_app
from app.storage import read_json, write_json
from app.auth import login_required
from datetime import datetime, timezone
import uuid

bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}

def _user_tasks(tasks, uid):
    return {k: v for k, v in tasks.items() if v["user_id"] == uid}

def _sorted(task_list, sort="created"):
    if sort == "priority":
        return sorted(task_list, key=lambda t: (t["completed"], PRIORITY_ORDER.get(t["priority"], 1)))
    if sort == "due":
        return sorted(task_list, key=lambda t: (t["completed"], t.get("due_date") or "9999"))
    # default: newest first
    return sorted(task_list, key=lambda t: (t["completed"], t.get("created_at", "")), reverse=True)

# ── List ──────────────────────────────────────────────────────
@bp.get("/")
@login_required
def get_tasks():
    sort  = request.args.get("sort", "created")
    tasks = read_json(current_app.config["TASKS_FILE"])
    items = list(_user_tasks(tasks, request.user_id).values())
    return jsonify(_sorted(items, sort))

# ── Create ────────────────────────────────────────────────────
@bp.post("/")
@login_required
def create_task():
    data  = request.get_json(silent=True) or {}
    title = data.get("title", "").strip()
    if not title:
        return jsonify({"error": "Title required"}), 400
    if len(title) > 200:
        return jsonify({"error": "Title too long"}), 400

    tasks = read_json(current_app.config["TASKS_FILE"])
    tid   = str(uuid.uuid4())
    task  = {
        "id":          tid,
        "user_id":     request.user_id,
        "title":       title,
        "description": data.get("description", "")[:500],
        "priority":    data.get("priority", "medium") if data.get("priority") in ("high","medium","low") else "medium",
        "category":    data.get("category", "general"),
        "due_date":    data.get("due_date", ""),
        "completed":   False,
        "completed_at": None,
        "created_at":  datetime.now(timezone.utc).isoformat(),
    }
    tasks[tid] = task
    write_json(current_app.config["TASKS_FILE"], tasks)
    return jsonify(task), 201

# ── Update ────────────────────────────────────────────────────
@bp.put("/<tid>")
@login_required
def update_task(tid):
    tasks = read_json(current_app.config["TASKS_FILE"])
    if tid not in tasks or tasks[tid]["user_id"] != request.user_id:
        return jsonify({"error": "Not found"}), 404

    data    = request.get_json(silent=True) or {}
    allowed = ["title", "description", "priority", "category", "due_date", "completed"]
    for key in allowed:
        if key in data:
            tasks[tid][key] = data[key]

    # Stamp completed_at when toggling done
    if "completed" in data:
        tasks[tid]["completed_at"] = datetime.now(timezone.utc).isoformat() if data["completed"] else None

    write_json(current_app.config["TASKS_FILE"], tasks)
    return jsonify(tasks[tid])

# ── Bulk complete ─────────────────────────────────────────────
@bp.post("/bulk-complete")
@login_required
def bulk_complete():
    data = request.get_json(silent=True) or {}
    ids  = data.get("ids", [])
    if not isinstance(ids, list) or not ids:
        return jsonify({"error": "ids list required"}), 400

    tasks     = read_json(current_app.config["TASKS_FILE"])
    now_iso   = datetime.now(timezone.utc).isoformat()
    updated   = []
    for tid in ids:
        if tid in tasks and tasks[tid]["user_id"] == request.user_id:
            tasks[tid]["completed"]    = True
            tasks[tid]["completed_at"] = now_iso
            updated.append(tasks[tid])

    write_json(current_app.config["TASKS_FILE"], tasks)
    return jsonify({"updated": len(updated), "tasks": updated})

# ── Delete ────────────────────────────────────────────────────
@bp.delete("/<tid>")
@login_required
def delete_task(tid):
    tasks = read_json(current_app.config["TASKS_FILE"])
    if tid not in tasks or tasks[tid]["user_id"] != request.user_id:
        return jsonify({"error": "Not found"}), 404
    del tasks[tid]
    write_json(current_app.config["TASKS_FILE"], tasks)
    return jsonify({"ok": True})
