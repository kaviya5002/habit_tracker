from flask import Blueprint, request, jsonify, current_app
from app.storage import read_json
from app.auth import login_required
from datetime import datetime, timezone, timedelta

bp = Blueprint("reports", __name__, url_prefix="/api/reports")

# ── Shared helpers ────────────────────────────────────────────

def _load(uid):
    tasks  = [t for t in read_json(current_app.config["TASKS_FILE"]).values()  if t["user_id"] == uid]
    habits = [h for h in read_json(current_app.config["HABITS_FILE"]).values() if h["user_id"] == uid]
    timers = read_json(current_app.config["TIMERS_FILE"]).get(uid, [])
    return tasks, habits, timers

def _day(now, offset=0):
    return (now - timedelta(days=offset)).date().isoformat()

def _completed_on(tasks, date):
    return sum(1 for t in tasks if t.get("completed") and
               (t.get("completed_at") or t.get("created_at", ""))[:10] == date)

def _focus_on(timers, date):
    return sum(s["duration"] for s in timers if s["date"] == date)

def _habits_on(habits, date):
    total = len(habits)
    done  = sum(1 for h in habits if date in h.get("completions", []))
    return done, total

def _productivity_score(tasks, habits, timer_secs_today):
    total = len(tasks)
    comp  = sum(1 for t in tasks if t["completed"])
    task_score  = (comp / total * 40) if total else 0
    today       = datetime.now(timezone.utc).date().isoformat()
    total_h     = len(habits)
    done_h      = sum(1 for h in habits if today in h.get("completions", []))
    habit_score = (done_h / total_h * 30) if total_h else 0
    time_score  = min(timer_secs_today / 3600 * 10, 30)
    return round(task_score + habit_score + time_score)

# ── /summary  (dashboard + reports overview) ─────────────────

@bp.get("/summary")
@login_required
def summary():
    uid            = request.user_id
    tasks, habits, timers = _load(uid)
    now            = datetime.now(timezone.utc)
    today          = now.date().isoformat()
    week_ago       = _day(now, 7)

    completed  = [t for t in tasks if t["completed"]]
    pending    = [t for t in tasks if not t["completed"]]
    overdue    = [t for t in pending if t.get("due_date") and t["due_date"] < today]

    priority_dist = {"high": 0, "medium": 0, "low": 0}
    for t in tasks:
        priority_dist[t.get("priority", "medium")] = priority_dist.get(t.get("priority","medium"), 0) + 1

    category_dist = {}
    for t in tasks:
        c = t.get("category", "general")
        category_dist[c] = category_dist.get(c, 0) + 1

    habits_today = sum(1 for h in habits if today in h.get("completions", []))
    top_streak   = max((h["streak"] for h in habits), default=0)

    weekly_completions = []
    for i in range(6, -1, -1):
        day = _day(now, i)
        weekly_completions.append({"date": day, "count": _completed_on(tasks, day)})
    weekly_completions.reverse()

    timers_today = _focus_on(timers, today)
    timers_week  = sum(_focus_on(timers, _day(now, i)) for i in range(7))

    heatmap_days = {}
    for i in range(27, -1, -1):
        day = _day(now, i)
        heatmap_days[day] = sum(1 for h in habits if day in h.get("completions", []))

    score = _productivity_score(tasks, habits, timers_today)

    return jsonify({
        "productivity_score": score,
        "tasks": {
            "total": len(tasks), "completed": len(completed),
            "pending": len(pending), "overdue": len(overdue),
            "completion_rate": round(len(completed) / len(tasks) * 100, 1) if tasks else 0,
            "priority_distribution": priority_dist,
            "category_distribution": category_dist,
            "weekly_completions": weekly_completions,
        },
        "habits": {
            "total": len(habits), "completed_today": habits_today,
            "active_this_week": sum(1 for h in habits if any(d >= week_ago for d in h.get("completions", []))),
            "top_streak": top_streak,
            "heatmap": [{"date": d, "count": c} for d, c in heatmap_days.items()],
        },
        "time": {
            "today_seconds": timers_today, "week_seconds": timers_week,
            "today_hours": round(timers_today / 3600, 1),
            "week_hours":  round(timers_week  / 3600, 1),
        }
    })

# ── /daily  (today's detailed report) ────────────────────────

@bp.get("/daily")
@login_required
def daily():
    uid            = request.user_id
    tasks, habits, timers = _load(uid)
    now            = datetime.now(timezone.utc)
    today          = now.date().isoformat()
    yesterday      = _day(now, 1)

    tasks_today     = _completed_on(tasks, today)
    tasks_yesterday = _completed_on(tasks, yesterday)
    focus_today     = _focus_on(timers, today)
    focus_yesterday = _focus_on(timers, yesterday)
    habits_done, habits_total = _habits_on(habits, today)

    # Hourly focus breakdown (from timer sessions today)
    hourly = {str(h).zfill(2): 0 for h in range(24)}
    for s in timers:
        if s["date"] == today:
            hour = datetime.fromisoformat(s["logged_at"]).astimezone(timezone.utc).strftime("%H")
            hourly[hour] = hourly.get(hour, 0) + s["duration"]

    # Per-habit status today
    habit_status = [
        {
            "name":   h["name"],
            "color":  h["color"],
            "done":   today in h.get("completions", []),
            "streak": h["streak"],
        }
        for h in habits
    ]

    # Pending tasks due today or overdue
    urgent = [
        {"title": t["title"], "priority": t["priority"], "due": t.get("due_date", "")}
        for t in tasks
        if not t["completed"] and t.get("due_date") and t["due_date"] <= today
    ][:10]

    score = _productivity_score(tasks, habits, focus_today)

    return jsonify({
        "date":  today,
        "score": score,
        "tasks": {
            "completed_today":    tasks_today,
            "completed_yesterday": tasks_yesterday,
            "delta":              tasks_today - tasks_yesterday,
            "pending_urgent":     urgent,
        },
        "focus": {
            "today_seconds":     focus_today,
            "yesterday_seconds": focus_yesterday,
            "today_hours":       round(focus_today / 3600, 2),
            "delta_seconds":     focus_today - focus_yesterday,
            "hourly_breakdown":  [{"hour": h, "seconds": s} for h, s in sorted(hourly.items())],
        },
        "habits": {
            "done":    habits_done,
            "total":   habits_total,
            "rate":    round(habits_done / habits_total * 100) if habits_total else 0,
            "details": habit_status,
        },
    })

# ── /weekly  (this week vs last week) ────────────────────────

@bp.get("/weekly")
@login_required
def weekly():
    uid            = request.user_id
    tasks, habits, timers = _load(uid)
    now            = datetime.now(timezone.utc)

    def week_range(offset_weeks=0):
        end   = now - timedelta(weeks=offset_weeks)
        start = end - timedelta(days=6)
        return [_day(end, i) for i in range(6, -1, -1)]

    this_week = week_range(0)
    last_week = week_range(1)

    def week_stats(days):
        tasks_done  = sum(_completed_on(tasks, d) for d in days)
        focus_secs  = sum(_focus_on(timers, d) for d in days)
        habit_checks = sum(_habits_on(habits, d)[0] for d in days)
        return {
            "tasks_completed": tasks_done,
            "focus_hours":     round(focus_secs / 3600, 1),
            "habit_checks":    habit_checks,
            "daily_tasks":     [{"date": d, "count": _completed_on(tasks, d)} for d in days],
            "daily_focus":     [{"date": d, "hours": round(_focus_on(timers, d) / 3600, 2)} for d in days],
            "daily_habits":    [{"date": d, "done": _habits_on(habits, d)[0], "total": _habits_on(habits, d)[1]} for d in days],
        }

    tw = week_stats(this_week)
    lw = week_stats(last_week)

    # Per-habit consistency this week
    habit_consistency = []
    for h in habits:
        done_this = sum(1 for d in this_week if d in h.get("completions", []))
        done_last = sum(1 for d in last_week if d in h.get("completions", []))
        habit_consistency.append({
            "name":       h["name"],
            "color":      h["color"],
            "streak":     h["streak"],
            "this_week":  done_this,
            "last_week":  done_last,
            "rate":       round(done_this / 7 * 100),
            "total_completions": len(h.get("completions", [])),
        })

    return jsonify({
        "this_week": tw,
        "last_week": lw,
        "comparison": {
            "tasks_delta":  tw["tasks_completed"] - lw["tasks_completed"],
            "focus_delta":  round(tw["focus_hours"] - lw["focus_hours"], 1),
            "habits_delta": tw["habit_checks"] - lw["habit_checks"],
        },
        "habit_consistency": sorted(habit_consistency, key=lambda x: -x["rate"]),
    })

# ── /trends  (30-day rolling data for line charts) ───────────

@bp.get("/trends")
@login_required
def trends():
    uid            = request.user_id
    tasks, habits, timers = _load(uid)
    now            = datetime.now(timezone.utc)
    days           = 30

    daily = []
    for i in range(days - 1, -1, -1):
        day         = _day(now, i)
        done, total = _habits_on(habits, day)
        daily.append({
            "date":         day,
            "tasks":        _completed_on(tasks, day),
            "focus_hours":  round(_focus_on(timers, day) / 3600, 2),
            "habits_done":  done,
            "habits_total": total,
            "habit_rate":   round(done / total * 100) if total else 0,
        })

    # Rolling 7-day averages
    def rolling_avg(values, window=7):
        result = []
        for i, v in enumerate(values):
            window_vals = values[max(0, i - window + 1): i + 1]
            result.append(round(sum(window_vals) / len(window_vals), 2))
        return result

    task_vals  = [d["tasks"]       for d in daily]
    focus_vals = [d["focus_hours"] for d in daily]
    habit_vals = [d["habit_rate"]  for d in daily]

    return jsonify({
        "days": days,
        "daily": daily,
        "rolling_avg": {
            "tasks":       rolling_avg(task_vals),
            "focus_hours": rolling_avg(focus_vals),
            "habit_rate":  rolling_avg(habit_vals),
        }
    })
