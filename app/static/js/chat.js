/* chat.js — AI chatbot: typewriter effect, history, date separators, clear */

const Chat = (() => {
  let isTyping    = false;
  let historyLoaded = false;
  const MAX_CHARS = 1000;

  const userInitial = () => (JSON.parse(localStorage.getItem("user") || "{}").name || "U")[0].toUpperCase();
  const userName    = () =>  JSON.parse(localStorage.getItem("user") || "{}").name || "You";

  // ── Elements ──────────────────────────────────────────────
  const el = {
    get messages()  { return document.getElementById("chat-messages"); },
    get input()     { return document.getElementById("chat-input"); },
    get sendBtn()   { return document.getElementById("chat-send"); },
    get counter()   { return document.getElementById("char-counter"); },
    get empty()     { return document.getElementById("chat-empty"); },
    get clearBtn()  { return document.getElementById("clear-chat-btn"); },
  };

  // ── Load history on view open ─────────────────────────────
  async function load() {
    if (historyLoaded) return;
    try {
      const history = await Api.get("/chat/history");
      if (history.length) {
        hideEmpty();
        let lastDate = null;
        history.slice(-30).forEach(entry => {
          const date = entry.ts.slice(0, 10);
          if (date !== lastDate) { appendDateSeparator(date); lastDate = date; }
          appendBubble("user", entry.user, entry.ts, false);
          appendBubble("bot",  entry.bot,  entry.ts, false);
        });
        scrollToBottom();
      }
      historyLoaded = true;
    } catch (_) {}
  }

  // ── Date separator ────────────────────────────────────────
  function appendDateSeparator(isoDate) {
    const label = formatDateLabel(isoDate);
    const div   = document.createElement("div");
    div.className = "chat-date-sep";
    div.innerHTML = `<span>${label}</span>`;
    el.messages.appendChild(div);
  }

  function formatDateLabel(isoDate) {
    const d     = new Date(isoDate + "T00:00:00");
    const today = new Date(); today.setHours(0,0,0,0);
    const yest  = new Date(today); yest.setDate(yest.getDate() - 1);
    if (d.getTime() === today.getTime()) return "Today";
    if (d.getTime() === yest.getTime())  return "Yesterday";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  // ── Append bubble ─────────────────────────────────────────
  function appendBubble(role, text, ts = null, animate = true) {
    hideEmpty();
    const time = ts ? new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    const div  = document.createElement("div");
    div.className = `chat-msg ${role}${animate ? " msg-new" : ""}`;

    const avatarHtml = role === "bot"
      ? `<div class="msg-avatar bot-avatar">🤖</div>`
      : `<div class="msg-avatar user-avatar">${userInitial()}</div>`;

    const nameHtml = `<div class="msg-name">${role === "bot" ? "FlowAI Coach" : userName()}</div>`;

    div.innerHTML = `
      ${avatarHtml}
      <div class="msg-content">
        ${nameHtml}
        <div class="msg-bubble" id="bubble-${Date.now()}-${Math.random().toString(36).slice(2)}"></div>
        ${time ? `<div class="msg-time">${time}</div>` : ""}
      </div>`;

    el.messages.appendChild(div);
    const bubble = div.querySelector(".msg-bubble");

    if (animate && role === "bot") {
      typewriterRender(bubble, text);
    } else {
      bubble.innerHTML = formatMessage(text);
    }

    scrollToBottom();
    return bubble;
  }

  // ── Typewriter effect ─────────────────────────────────────
  function typewriterRender(el, text, speed = 18) {
    el.classList.add("typing-cursor");
    let i = 0;
    const chars = [...text];   // handles emoji correctly
    const tick  = () => {
      if (i < chars.length) {
        el.textContent += chars[i++];
        scrollToBottom();
        setTimeout(tick, speed + Math.random() * 10);
      } else {
        el.classList.remove("typing-cursor");
        el.innerHTML = formatMessage(text);  // apply full formatting after done
      }
    };
    tick();
  }

  // ── Format message text (bold **x**, line breaks) ─────────
  function formatMessage(text) {
    return escHtml(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }

  // ── Typing indicator ──────────────────────────────────────
  function showTyping() {
    const div = document.createElement("div");
    div.className = "typing-indicator";
    div.id = "typing-indicator";
    div.innerHTML = `
      <div class="msg-avatar bot-avatar">🤖</div>
      <div class="typing-dots">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>`;
    el.messages.appendChild(div);
    scrollToBottom();
  }

  function hideTyping() { document.getElementById("typing-indicator")?.remove(); }

  // ── Empty state ───────────────────────────────────────────
  function hideEmpty() {
    el.empty?.classList.add("hidden");
    el.messages.classList.remove("hidden");
  }

  function showEmpty() {
    el.empty?.classList.remove("hidden");
    el.messages.classList.add("hidden");
    historyLoaded = false;
  }

  // ── Scroll ────────────────────────────────────────────────
  function scrollToBottom() {
    el.messages.scrollTop = el.messages.scrollHeight;
  }

  // ── Send message ──────────────────────────────────────────
  async function sendMessage() {
    if (isTyping) return;
    const text = el.input.value.trim();
    if (!text) return;

    // Check today's date for separator
    const today = new Date().toISOString().slice(0, 10);
    const lastSep = el.messages.querySelector(".chat-date-sep:last-of-type");
    const lastSepDate = lastSep?.dataset.date;
    if (lastSepDate !== today) {
      appendDateSeparator(today);
      el.messages.querySelector(".chat-date-sep:last-child").dataset.date = today;
    }

    el.input.value = "";
    updateCounter(0);
    resetTextareaHeight();
    appendBubble("user", text, new Date().toISOString());

    isTyping = true;
    el.sendBtn.disabled = true;
    showTyping();

    try {
      const data = await Api.post("/chat/", { message: text });
      hideTyping();
      setTimeout(() => appendBubble("bot", data.reply, data.ts, true), 120);
    } catch (err) {
      hideTyping();
      const msg = err.status === 429
        ? "You're sending messages too fast. Take a breath! 😊"
        : "I'm having trouble connecting right now. Please try again.";
      appendBubble("bot", msg, new Date().toISOString(), false);
    } finally {
      isTyping = false;
      el.sendBtn.disabled = false;
      el.input.focus();
    }
  }

  // ── Clear history ─────────────────────────────────────────
  async function clearHistory() {
    if (!confirm("Clear all chat history?")) return;
    try {
      await Api.delete("/chat/clear");
      el.messages.innerHTML = "";
      showEmpty();
      App.toast("Chat history cleared", "info");
    } catch (_) { App.toast("Failed to clear history", "error"); }
  }

  // ── Textarea auto-resize + char counter ──────────────────
  function updateCounter(len) {
    if (!el.counter) return;
    el.counter.textContent = `${len} / ${MAX_CHARS}`;
    el.counter.classList.toggle("counter-warn", len > MAX_CHARS * 0.85);
    el.counter.classList.toggle("counter-limit", len >= MAX_CHARS);
  }

  function resetTextareaHeight() {
    if (!el.input) return;
    el.input.style.height = "auto";
  }

  function autoResize() {
    const ta = el.input;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    el.sendBtn.addEventListener("click", sendMessage);

    el.input.addEventListener("input", () => {
      const len = el.input.value.length;
      updateCounter(len);
      autoResize();
      el.sendBtn.disabled = len === 0 || isTyping;
    });

    el.input.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Quick prompt buttons (both in empty state and input area)
    document.querySelectorAll(".quick-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        el.input.value = btn.dataset.msg;
        updateCounter(btn.dataset.msg.length);
        autoResize();
        el.sendBtn.disabled = false;
        sendMessage();
      });
    });

    el.clearBtn?.addEventListener("click", clearHistory);
  }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  return { init, load };
})();
