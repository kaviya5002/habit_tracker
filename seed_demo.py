"""Seed a demo user so the app works out of the box."""
import json, os, uuid
from werkzeug.security import generate_password_hash

DATA_DIR   = os.path.join(os.path.dirname(__file__), "data")
USERS_FILE = os.path.join(DATA_DIR, "users.json")

os.makedirs(DATA_DIR, exist_ok=True)

# Load existing users
users = {}
if os.path.exists(USERS_FILE):
    with open(USERS_FILE) as f:
        try: users = json.load(f)
        except: pass

# Only seed if demo user doesn't exist
if not any(u["email"] == "test@demo.com" for u in users.values()):
    uid = str(uuid.uuid4())
    users[uid] = {
        "id": uid,
        "name": "Demo User",
        "email": "test@demo.com",
        "password": generate_password_hash("password123", method="pbkdf2:sha256", salt_length=16),
        "created_at": "2024-01-01T00:00:00"
    }
    with open(USERS_FILE, "w") as f:
        json.dump(users, f, indent=2)
    print("[OK] Demo user created: test@demo.com / password123")
else:
    print("[OK] Demo user already exists")
