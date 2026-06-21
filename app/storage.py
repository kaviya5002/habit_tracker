import os
import json
import tempfile

def ensure_data_files(app):
    os.makedirs(app.config["DATA_DIR"], exist_ok=True)
    for f in [
        app.config["USERS_FILE"], app.config["TASKS_FILE"],
        app.config["HABITS_FILE"], app.config["CHAT_FILE"],
        app.config["RATE_FILE"],   app.config["TIMERS_FILE"],
        app.config["MOOD_FILE"],   app.config["GAMIFICATION_FILE"]
    ]:
        if not os.path.exists(f):
            with open(f, "w") as fh:
                json.dump({}, fh)

def read_json(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, FileNotFoundError):
        return {}

def write_json(path, data):
    """Atomic write: write to temp file then replace to prevent corruption."""
    dir_name = os.path.dirname(path)
    fd, tmp_path = tempfile.mkstemp(dir=dir_name, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, default=str)
        os.replace(tmp_path, path)
    except Exception:
        os.unlink(tmp_path)
        raise
