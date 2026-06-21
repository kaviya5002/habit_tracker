/* habits.js — Habit tracking, streak display, 28-day heatmap, toggle check */

const Habits = (() => {
  let allHabits = [];

  async function load() {
    try {
      allHabits = await Api.get("/habits/");
      render();
    } catch (_) { App.toast("Failed to load habits", "error"); }
  }

  function render() {
    const list  = document.getElementById("habits-list");
    const today = new Date().toISOString().slice(0, 10);
    if (!allHabits.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🔥</div><p>No habits yet. Start building one!</p></div>`;
      return;
    }
    list.innerHTML = allHabits.map(h => habitCard(h, today)).join("");
    App.staggerNewCards?.(list);
    list.querySelectorAll(".habit-check-btn").forEach(btn =>
      btn.addEventListener("click", () => checkHabit(btn.dataset.id)));
    list.querySelectorAll(".habit-delete-btn").forEach(btn =>
      btn.addEventListener("click", () => deleteHabit(btn.dataset.id)));
  }

  function habitCard(h, today) {
    const done    = (h.completions || []).includes(today);
    const heatmap = (h.heatmap || []);
    const maxCount = 1; // binary per habit
    return `
    <div class="habit-card">
      <div class="habit-color-bar" style="background:${h.color}"></div>
      <div class="habit-header">
        <span class="habit-name">${escHtml(h.name)}</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <span class="habit-freq">${h.frequency}</span>
          <button class="btn-icon habit-delete-btn" data-id="${h.id}" title="Delete">🗑</button>
        </div>
      </div>
      <div class="habit-streak">
        <span class="streak-flame" style="filter:drop-shadow(0 0 6px ${h.color})">🔥</span>
        <span class="streak-count">${h.streak}</span>
        <span class="streak-label">day streak</span>
      </div>
      <button class="habit-check-btn ${done ? "done" : ""}" data-id="${h.id}">
        ${done ? "✓ Done today — tap to undo" : "Mark as done today"}
      </button>
      <div class="habit-heatmap-mini">
        ${heatmap.map(d => `<div class="heatmap-cell ${d.done ? "done" : ""}" style="${d.done ? `background:${h.color};box-shadow:0 0 4px ${h.color}66` : ""}" title="${d.date}"></div>`).join("")}
      </div>
      <div class="habit-footer">
        <span class="habit-completions">${(h.completions || []).length} total completions</span>
        <span class="habit-completions">${countWeek(h.completions)} this week</span>
      </div>
    </div>`;
  }

  function countWeek(completions) {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const cutoff = weekAgo.toISOString().slice(0, 10);
    return (completions || []).filter(d => d >= cutoff).length;
  }

  async function checkHabit(id) {
    try {
      const updated = await Api.post(`/habits/${id}/check`);
      allHabits = allHabits.map(h => h.id === id ? updated : h);
      render();
      const today = new Date().toISOString().slice(0, 10);
      const done  = (updated.completions || []).includes(today);
      App.toast(done ? `🔥 Streak: ${updated.streak} days!` : "Habit unchecked", done ? "success" : "info");
    } catch (_) { App.toast("Failed to update habit", "error"); }
  }

  async function deleteHabit(id) {
    if (!confirm("Delete this habit?")) return;
    try {
      await Api.delete(`/habits/${id}`);
      allHabits = allHabits.filter(h => h.id !== id);
      render();
      App.toast("Habit deleted", "info");
    } catch (_) { App.toast("Delete failed", "error"); }
  }

  async function handleCreate(e) {
    e.preventDefault();
    const name      = document.getElementById("habit-name").value.trim();
    const frequency = document.getElementById("habit-frequency").value;
    const color     = document.getElementById("habit-color").value;
    if (!name) return App.toast("Habit name is required", "error");
    try {
      const created = await Api.post("/habits/", { name, frequency, color });
      allHabits.unshift(created);
      document.getElementById("habit-modal").classList.add("hidden");
      document.getElementById("habit-form").reset();
      render();
      App.toast("Habit created! 🎯", "success");
    } catch (_) { App.toast("Failed to create habit", "error"); }
  }

  function init() {
    document.getElementById("open-habit-modal").addEventListener("click", () =>
      document.getElementById("habit-modal").classList.remove("hidden"));
    document.getElementById("habit-form").addEventListener("submit", handleCreate);
  }

  function escHtml(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }

  return { init, load, getAll: () => allHabits };
})();
