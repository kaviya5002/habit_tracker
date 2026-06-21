/* timer.js — Focus timer: free-run + countdown, laps, session log, daily total */

const Timer = (() => {
  let intervalId   = null;
  let startTime    = null;
  let elapsed      = 0;          // seconds accumulated
  let isRunning    = false;
  let presetSecs   = 0;          // 0 = free run
  let laps         = [];
  let sessions     = [];

  const CIRCUMFERENCE = 2 * Math.PI * 88;   // matches SVG r="88"

  // ── Elements ──────────────────────────────────────────────
  const el = {
    display:    () => document.getElementById("timer-display"),
    modeLabel:  () => document.getElementById("timer-mode-label"),
    toggleBtn:  () => document.getElementById("timer-toggle"),
    resetBtn:   () => document.getElementById("timer-reset"),
    lapBtn:     () => document.getElementById("timer-lap"),
    labelInput: () => document.getElementById("timer-label"),
    logEl:      () => document.getElementById("timer-log"),
    logCount:   () => document.getElementById("timer-log-count"),
    todayTotal: () => document.getElementById("timer-today-total"),
    ring:       () => document.getElementById("timer-ring-progress"),
  };

  // ── Format helpers ────────────────────────────────────────
  function fmtTime(secs) {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  }
  function pad(n) { return String(n).padStart(2, "0"); }

  function fmtDuration(secs) {
    if (secs < 60)   return `${secs}s`;
    if (secs < 3600) return `${Math.floor(secs/60)}m ${secs%60}s`;
    return `${Math.floor(secs/3600)}h ${Math.floor((secs%3600)/60)}m`;
  }

  // ── Ring progress ─────────────────────────────────────────
  function updateRing(elapsed, total) {
    const ring = el.ring();
    if (!ring) return;
    ring.style.strokeDasharray  = CIRCUMFERENCE;
    if (total > 0) {
      const progress = Math.min(elapsed / total, 1);
      ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
    } else {
      // Free run: fill slowly over 60 min
      const progress = Math.min(elapsed / 3600, 1);
      ring.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);
    }
  }

  // ── Tick ──────────────────────────────────────────────────
  function tick() {
    elapsed = Math.floor((Date.now() - startTime) / 1000);
    const display = presetSecs > 0 ? Math.max(presetSecs - elapsed, 0) : elapsed;
    el.display().textContent = fmtTime(display);
    updateRing(elapsed, presetSecs);

    if (presetSecs > 0 && elapsed >= presetSecs) {
      finishCountdown();
    }
  }

  function finishCountdown() {
    stop();
    el.modeLabel().textContent = "Done! 🎉";
    App.toast("Focus session complete! Great work 🚀", "success");
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("FlowAI Timer ⏱", { body: "Your focus session is complete!" });
    }
    logSession();
  }

  // ── Start / Stop ──────────────────────────────────────────
  function start() {
    startTime  = Date.now() - elapsed * 1000;
    isRunning  = true;
    intervalId = setInterval(tick, 500);
    el.toggleBtn().innerHTML = "⏸ Pause";
    el.lapBtn().disabled     = false;
    el.modeLabel().textContent = presetSecs > 0 ? `${Math.floor(presetSecs/60)}m countdown` : "Free run";
    document.querySelectorAll(".preset-btn").forEach(b => b.disabled = true);
  }

  function pause() {
    clearInterval(intervalId);
    isRunning = false;
    el.toggleBtn().innerHTML = "▶ Resume";
    el.modeLabel().textContent = "Paused";
  }

  function stop() {
    clearInterval(intervalId);
    isRunning = false;
    el.toggleBtn().innerHTML = "▶ Start";
    el.lapBtn().disabled     = true;
    document.querySelectorAll(".preset-btn").forEach(b => b.disabled = false);
  }

  function reset() {
    stop();
    elapsed = 0;
    laps    = [];
    el.display().textContent   = presetSecs > 0 ? fmtTime(presetSecs) : "00:00";
    el.modeLabel().textContent = "Ready";
    updateRing(0, presetSecs);
  }

  function addLap() {
    if (!isRunning) return;
    laps.push(elapsed);
    App.toast(`Lap ${laps.length}: ${fmtDuration(elapsed)}`, "info");
  }

  // ── Log session to backend ────────────────────────────────
  async function logSession() {
    if (elapsed < 10) return;   // ignore < 10s
    const label = el.labelInput().value.trim() || "Focus session";
    try {
      const entry = await Api.post("/timers/log", { label, duration: elapsed });
      sessions.unshift(entry);
      renderLog();
      updateTodayTotal();
      App.toast(`Logged: ${fmtDuration(elapsed)}`, "success");
    } catch (_) { App.toast("Failed to log session", "error"); }
  }

  // ── Load sessions ─────────────────────────────────────────
  async function load() {
    try {
      sessions = await Api.get("/timers/");
      renderLog();
      updateTodayTotal();
    } catch (_) {}
  }

  function renderLog() {
    const log   = el.logEl();
    const count = el.logCount();
    if (!log) return;
    if (!sessions.length) {
      log.innerHTML = `<div class="timer-log-empty">No sessions yet. Start your first focus session!</div>`;
      if (count) count.textContent = "0 sessions";
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (count) count.textContent = `${sessions.length} sessions`;
    log.innerHTML = sessions.slice(0, 30).map(s => {
      const isToday = s.date === today;
      const time    = new Date(s.logged_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return `
      <div class="timer-log-item ${isToday ? "today" : ""}">
        <div class="log-item-left">
          <span class="log-label">${escHtml(s.label)}</span>
          <span class="log-meta">${isToday ? "Today" : s.date} · ${time}</span>
        </div>
        <div class="log-item-right">
          <span class="log-duration">${fmtDuration(s.duration)}</span>
          <button class="btn-icon log-delete-btn" data-id="${s.id}" title="Delete">🗑</button>
        </div>
      </div>`;
    }).join("");
    log.querySelectorAll(".log-delete-btn").forEach(btn =>
      btn.addEventListener("click", () => deleteSession(btn.dataset.id)));
  }

  async function deleteSession(id) {
    try {
      await Api.delete(`/timers/${id}`);
      sessions = sessions.filter(s => s.id !== id);
      renderLog();
      updateTodayTotal();
      App.toast("Session deleted", "info");
    } catch (_) { App.toast("Delete failed", "error"); }
  }

  function updateTodayTotal() {
    const today = new Date().toISOString().slice(0, 10);
    const secs  = sessions.filter(s => s.date === today).reduce((a, s) => a + s.duration, 0);
    const h     = Math.floor(secs / 3600);
    const m     = Math.floor((secs % 3600) / 60);
    const el2   = el.todayTotal();
    if (el2) el2.textContent = `${h}h ${m}m today`;
    // Also update dashboard stat
    const statEl = document.getElementById("stat-time-today");
    if (statEl) statEl.textContent = h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    el.toggleBtn()?.addEventListener("click", () => {
      if (isRunning) pause();
      else if (elapsed > 0) start();   // resume
      else start();
    });

    el.resetBtn()?.addEventListener("click", () => {
      if (isRunning && !confirm("Stop and reset timer?")) return;
      if (isRunning && elapsed >= 10) logSession();
      reset();
    });

    el.lapBtn()?.addEventListener("click", addLap);

    document.querySelectorAll(".preset-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".preset-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        presetSecs = parseInt(btn.dataset.mins) * 60;
        reset();
        el.display().textContent = presetSecs > 0 ? fmtTime(presetSecs) : "00:00";
      });
    });

    // Log session when user navigates away mid-session
    document.querySelectorAll(".nav-item").forEach(item => {
      item.addEventListener("click", () => {
        if (isRunning && elapsed >= 10) {
          pause();
          logSession();
        }
      });
    });
  }

  function escHtml(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }

  return { init, load, getTodaySecs: () => {
    const today = new Date().toISOString().slice(0, 10);
    return sessions.filter(s => s.date === today).reduce((a, s) => a + s.duration, 0);
  }};
})();
