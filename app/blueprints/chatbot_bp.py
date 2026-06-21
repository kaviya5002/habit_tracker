from flask import Blueprint, request, jsonify, current_app
from app.storage import read_json, write_json
from app.auth import login_required
from datetime import datetime, timezone
import uuid, random, re

bp = Blueprint("chatbot", __name__, url_prefix="/api/chat")

# ── Intent patterns ───────────────────────────────────────────────────────────
INTENTS = [
    ("pomodoro",    r"pomodoro|25.?min|timer|time.?block"),
    ("focus",       r"focus|concentrat|distract|deep.?work|flow.?state"),
    ("task",        r"\btask|todo|to-do|deadline|prioriti|backlog|eisenhower"),
    ("habit",       r"habit|streak|routine|daily|consistent|chain"),
    ("motivation",  r"motivat|inspir|stuck|lazy|procrastinat|burnout|overwhelm"),
    ("sleep",       r"sleep|rest|tired|energy|fatigue|recover"),
    ("goal",        r"\bgoal|objective|okr|milestone|target|vision"),
    ("stress",      r"stress|anxious|anxiety|pressure|overwhelm|mental"),
    ("learning",    r"learn|study|skill|course|read|book|practice"),
    ("exercise",    r"exercise|workout|gym|walk|run|physical|health"),
    ("morning",     r"morning|wake|routine|start.?day|alarm"),
    ("evening",     r"evening|night|wind.?down|reflect|journal|review"),
]

RESPONSES = {
    "pomodoro": [
        "The Pomodoro technique is powerful: 25 min deep work → 5 min break → repeat 4x → take a 20 min break. Your brain stays sharp and you avoid decision fatigue.",
        "Try time-blocking with Pomodoros: assign specific tasks to each 25-min block the night before. You'll start each session with zero friction.",
        "Pomodoro tip: during your 5-min break, stand up and look 20 feet away for 20 seconds. It resets your visual cortex and reduces eye strain significantly.",
    ],
    "focus": [
        "Deep focus requires removing friction before you start. Close tabs, silence notifications, and write the ONE thing you're working on on a sticky note in front of you.",
        "The 'two-minute rule' for focus: if a distraction thought pops up, write it down and return to it later. Your brain relaxes knowing it won't forget — and you stay in flow.",
        "Try 'focus sprints': commit to just 10 minutes on a task. The hardest part is starting. Once you're in, momentum carries you far past 10 minutes.",
    ],
    "task": [
        "Use the Eisenhower Matrix: split tasks into Urgent+Important (do now), Important+Not Urgent (schedule), Urgent+Not Important (delegate), Neither (eliminate).",
        "Eat the frog first — tackle your most dreaded task before anything else. Everything after feels easier, and you carry momentum through the day.",
        "Break any task that takes more than 2 hours into subtasks. Smaller units give you more completion dopamine hits and make progress visible.",
    ],
    "habit": [
        "Habit stacking is the most reliable method: 'After I [existing habit], I will [new habit].' The existing habit acts as a trigger with zero extra willpower needed.",
        "The 2-minute rule for habits: make the new habit take less than 2 minutes to start. 'Read 30 pages' becomes 'open the book.' Starting is the whole battle.",
        "Never miss twice. Missing once is an accident. Missing twice is the start of a new (bad) habit. Get back on track the very next day, no matter what.",
    ],
    "motivation": [
        "Motivation follows action, not the other way around. Don't wait to feel motivated — start with 2 minutes of the task and motivation will catch up.",
        "Reframe your goals: instead of 'I have to do this,' say 'I get to do this.' Subtle, but it shifts your brain from obligation to opportunity.",
        "Write down your 'why' for each major goal. When motivation dips, reconnect with the reason — not the task. Purpose is a stronger fuel than willpower.",
    ],
    "sleep": [
        "Sleep is your #1 productivity tool. Even one night of 6 hours instead of 8 reduces cognitive performance by 25%. Protect your sleep like a meeting with your future self.",
        "Wind-down routine: no screens 30 min before bed, keep your room cool (65-68°F), and write tomorrow's top 3 tasks tonight. Your brain stops 'rehearsing' and lets you sleep.",
        "Consistent wake time matters more than consistent bedtime. Anchor your morning alarm and your sleep quality will improve within a week.",
    ],
    "goal": [
        "Use the OKR framework: set 1 Objective (inspiring direction) with 3 Key Results (measurable outcomes). Review weekly. It keeps goals alive instead of forgotten.",
        "Break annual goals into 90-day sprints. 90 days is short enough to stay urgent, long enough to make real progress. Review and reset every quarter.",
        "Write your goals in present tense as if already achieved: 'I am someone who exercises 4x per week.' Identity-based goals are far stickier than outcome-based ones.",
    ],
    "stress": [
        "When overwhelmed, do a 'brain dump': write every task, worry, and thought on paper. Your brain isn't designed to hold a to-do list — offload it and breathe.",
        "The 5-4-3-2-1 grounding technique: name 5 things you see, 4 you can touch, 3 you hear, 2 you smell, 1 you taste. It interrupts the stress loop instantly.",
        "Stress often comes from unclear priorities. Pick just ONE thing that would make today a win. Do that first. Everything else is a bonus.",
    ],
    "learning": [
        "The Feynman technique: after learning something, explain it in simple terms as if teaching a child. Gaps in your explanation reveal gaps in your understanding.",
        "Spaced repetition beats cramming every time. Review new material after 1 day, 3 days, 1 week, 2 weeks. Each review strengthens the neural pathway.",
        "Active recall beats re-reading. Close the book and write down everything you remember. The struggle to retrieve information is what makes it stick.",
    ],
    "exercise": [
        "Even a 10-minute walk boosts BDNF (brain-derived neurotrophic factor) — literally fertilizer for your neurons. Schedule movement like a meeting.",
        "Exercise before cognitively demanding work. A 20-min moderate workout increases focus and working memory for up to 2 hours afterward.",
        "Habit-stack exercise: lay out your workout clothes the night before. Reducing friction is the difference between going and not going.",
    ],
    "morning": [
        "A powerful morning routine has 3 parts: move your body (10 min), review your top 3 tasks for the day, and avoid your phone for the first 30 minutes.",
        "Don't check email or social media first thing. Your first 90 minutes are your peak cognitive window — protect them for your most important work.",
        "The night before is when your morning routine actually starts. Set out everything you need, write tomorrow's top task, and set a consistent alarm.",
    ],
    "evening": [
        "A 10-minute evening review is one of the highest-ROI habits: what did you accomplish, what's unfinished, and what's the ONE priority for tomorrow?",
        "Journaling before bed reduces anxiety and improves sleep quality. Even 3 sentences: what went well, what you'd do differently, what you're grateful for.",
        "Shut down ritual: close all tabs, write tomorrow's top task, say 'shutdown complete.' It signals your brain that work is done and rest can begin.",
    ],
    "default": [
        "I'm your AI productivity coach. Ask me about focus, tasks, habits, goals, sleep, stress, or morning routines — I'll give you actionable strategies.",
        "Great question! Tell me more about what you're working on and I'll tailor my advice to your specific situation.",
        "I specialize in productivity science. Try asking about the Pomodoro technique, habit stacking, deep work, or how to beat procrastination.",
        "What's your biggest productivity challenge right now? The more specific you are, the more targeted my advice can be.",
    ]
}

def detect_intent(message: str) -> str:
    msg = message.lower()
    for intent, pattern in INTENTS:
        if re.search(pattern, msg):
            return intent
    return "default"

def build_context_messages(history: list, new_message: str) -> list:
    """Build OpenAI message list with last 5 exchanges for context."""
    system = (
        "You are FlowAI, an expert productivity coach. "
        "Give concise, actionable advice in 2-4 sentences. "
        "Be warm, motivational, and specific. Use productivity science. "
        "Never give generic advice — always tie it to a concrete technique or framework."
    )
    messages = [{"role": "system", "content": system}]
    for entry in history[-5:]:
        messages.append({"role": "user",      "content": entry["user"]})
        messages.append({"role": "assistant", "content": entry["bot"]})
    messages.append({"role": "user", "content": new_message})
    return messages

def get_ai_response(message: str, history: list) -> str:
    api_key = current_app.config.get("OPENAI_API_KEY", "")
    if api_key:
        try:
            from openai import OpenAI
            client = OpenAI(api_key=api_key)
            resp = client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=build_context_messages(history, message),
                max_tokens=200,
                temperature=0.7,
            )
            return resp.choices[0].message.content.strip()
        except Exception:
            pass
    intent = detect_intent(message)
    return random.choice(RESPONSES.get(intent, RESPONSES["default"]))

# ── Routes ────────────────────────────────────────────────────────────────────

@bp.post("/")
@login_required
def chat():
    data    = request.get_json(silent=True) or {}
    message = data.get("message", "").strip()
    if not message:
        return jsonify({"error": "Message required"}), 400
    if len(message) > 1000:
        return jsonify({"error": "Message too long (max 1000 chars)"}), 400

    chats   = read_json(current_app.config["CHAT_FILE"])
    uid     = request.user_id
    history = chats.get(uid, [])

    reply = get_ai_response(message, history)

    entry = {
        "id":   str(uuid.uuid4()),
        "user": message,
        "bot":  reply,
        "ts":   datetime.now(timezone.utc).isoformat(),
        "intent": detect_intent(message),
    }
    history.append(entry)
    chats[uid] = history[-100:]          # keep last 100 exchanges
    write_json(current_app.config["CHAT_FILE"], chats)

    return jsonify({"reply": reply, "ts": entry["ts"], "intent": entry["intent"]})

@bp.get("/history")
@login_required
def history():
    chats = read_json(current_app.config["CHAT_FILE"])
    return jsonify(chats.get(request.user_id, [])[-50:])

@bp.delete("/clear")
@login_required
def clear_history():
    chats = read_json(current_app.config["CHAT_FILE"])
    chats[request.user_id] = []
    write_json(current_app.config["CHAT_FILE"], chats)
    return jsonify({"ok": True})
