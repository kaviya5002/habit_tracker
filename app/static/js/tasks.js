/* tasks.js — CRUD, bulk-complete, sort, select mode */

const Tasks = (() => {
  let allTasks     = [];
  let activeFilter = "all";
  let searchQuery  = "";
  let sortMode     = "created";
  let editingId    = null;
  let selectedIds  = new Set();

  // ── Load ──────────────────────────────────────────────────
  async function load() {
    try {
      allTasks = await Api.get(`/tasks/?sort=${sortMode}`);
      render();
    } catch (_) { App.toast("Failed to load tasks", "error"); }
  }

  // ── Filter + search ───────────────────────────────────────
  function getFiltered() {
    return allTasks.filter(t => {
      const matchFilter =
        activeFilter === "all"       ? true :
        activeFilter === "pending"   ? !t.completed :
        activeFilter === "completed" ? t.completed :
        t.priority === activeFilter;
      const matchSearch = !searchQuery ||
        t.title.toLowerCase().includes(searchQuery) ||
        (t.description || "").toLowerCase().includes(searchQuery);
      return matchFilter && matchSearch;
    });
  }

  // ── Render ────────────────────────────────────────────────
  function render() {
    const list  = document.getElementById("tasks-list");
    const tasks = getFiltered();
    if (!tasks.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📋</div><p>No tasks found. Create one!</p></div>`;
      updateBulkBar();
      return;
    }
    list.innerHTML = tasks.map(taskCard).join("");
    App.staggerNewCards?.(list);
    list.querySelectorAll(".task-checkbox").forEach(cb =>
      cb.addEventListener("click", () => toggleComplete(cb.dataset.id)));
    list.querySelectorAll(".task-select").forEach(cb =>
      cb.addEventListener("change", e => toggleSelect(e.target.dataset.id, e.target.checked)));
    list.querySelectorAll(".task-edit-btn").forEach(btn =>
      btn.addEventListener("click", () => openEdit(btn.dataset.id)));
    list.querySelectorAll(".task-delete-btn").forEach(btn =>
      btn.addEventListener("click", () => deleteTask(btn.dataset.id)));
    updateBulkBar();
  }

  function taskCard(t) {
    const today   = new Date().toISOString().slice(0, 10);
    const overdue = t.due_date && t.due_date < today && !t.completed;
    const sel     = selectedIds.has(t.id);
    return `
    <div class="task-card priority-${t.priority} ${t.completed ? "completed" : ""} ${sel ? "selected" : ""}">
      <div class="task-card-top">
        <input type="checkbox" class="task-select" data-id="${t.id}" ${sel ? "checked" : ""} title="Select" />
        <div class="task-checkbox ${t.completed ? "checked" : ""}" data-id="${t.id}">${t.completed ? "✓" : ""}</div>
        <span class="task-title">${escHtml(t.title)}</span>
      </div>
      ${t.description ? `<p class="task-desc">${escHtml(t.description)}</p>` : ""}
      <div class="task-meta">
        <span class="task-mini-priority priority-${t.priority}">${t.priority}</span>
        <span class="task-category">${t.category}</span>
        ${t.due_date ? `<span class="task-due ${overdue ? "overdue" : ""}">📅 ${t.due_date}${overdue ? " ⚠" : ""}</span>` : ""}
        <div class="task-actions">
          <button class="btn-icon task-edit-btn"   data-id="${t.id}" title="Edit">✏</button>
          <button class="btn-icon task-delete-btn" data-id="${t.id}" title="Delete">🗑</button>
        </div>
      </div>
    </div>`;
  }

  // ── Select mode ───────────────────────────────────────────
  function toggleSelect(id, checked) {
    checked ? selectedIds.add(id) : selectedIds.delete(id);
    const card = document.querySelector(`.task-card [data-id="${id}"].task-select`)?.closest(".task-card");
    card?.classList.toggle("selected", checked);
    updateBulkBar();
  }

  function updateBulkBar() {
    const bar   = document.getElementById("bulk-bar");
    const count = document.getElementById("bulk-count");
    if (!bar) return;
    if (selectedIds.size > 0) {
      bar.classList.remove("hidden");
      count.textContent = `${selectedIds.size} selected`;
    } else {
      bar.classList.add("hidden");
    }
  }

  async function bulkComplete() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    try {
      await Api.post("/tasks/bulk-complete", { ids });
      allTasks = allTasks.map(t => ids.includes(t.id) ? { ...t, completed: true } : t);
      selectedIds.clear();
      render();
      App.toast(`${ids.length} tasks completed! 🎉`, "success");
    } catch (_) { App.toast("Bulk complete failed", "error"); }
  }

  // ── Toggle complete ───────────────────────────────────────
  async function toggleComplete(id) {
    const task = allTasks.find(t => t.id === id);
    if (!task) return;
    try {
      const updated = await Api.put(`/tasks/${id}`, { completed: !task.completed });
      allTasks = allTasks.map(t => t.id === id ? updated : t);
      render();
      App.toast(updated.completed ? "Task completed! 🎉" : "Task reopened", "success");
    } catch (_) { App.toast("Update failed", "error"); }
  }

  // ── Delete ────────────────────────────────────────────────
  async function deleteTask(id) {
    if (!confirm("Delete this task?")) return;
    try {
      await Api.delete(`/tasks/${id}`);
      allTasks = allTasks.filter(t => t.id !== id);
      selectedIds.delete(id);
      render();
      App.toast("Task deleted", "info");
    } catch (_) { App.toast("Delete failed", "error"); }
  }

  // ── Modal ─────────────────────────────────────────────────
  function openNew() {
    editingId = null;
    document.getElementById("task-modal-title").textContent = "New Task";
    document.getElementById("task-form").reset();
    document.getElementById("task-id").value = "";
    document.getElementById("task-modal").classList.remove("hidden");
  }

  function openEdit(id) {
    const t = allTasks.find(t => t.id === id);
    if (!t) return;
    editingId = id;
    document.getElementById("task-modal-title").textContent = "Edit Task";
    document.getElementById("task-id").value       = t.id;
    document.getElementById("task-title").value    = t.title;
    document.getElementById("task-desc").value     = t.description || "";
    document.getElementById("task-priority").value = t.priority;
    document.getElementById("task-category").value = t.category;
    document.getElementById("task-due").value      = t.due_date || "";
    document.getElementById("task-modal").classList.remove("hidden");
  }

  async function handleSave(e) {
    e.preventDefault();
    const payload = {
      title:       document.getElementById("task-title").value.trim(),
      description: document.getElementById("task-desc").value.trim(),
      priority:    document.getElementById("task-priority").value,
      category:    document.getElementById("task-category").value,
      due_date:    document.getElementById("task-due").value,
    };
    if (!payload.title) return App.toast("Title is required", "error");
    try {
      if (editingId) {
        const updated = await Api.put(`/tasks/${editingId}`, payload);
        allTasks = allTasks.map(t => t.id === editingId ? updated : t);
        App.toast("Task updated", "success");
      } else {
        const created = await Api.post("/tasks/", payload);
        allTasks.unshift(created);
        App.toast("Task created! ✅", "success");
      }
      document.getElementById("task-modal").classList.add("hidden");
      render();
    } catch (_) { App.toast("Save failed", "error"); }
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    document.getElementById("open-task-modal").addEventListener("click", openNew);
    document.getElementById("task-form").addEventListener("submit", handleSave);

    document.querySelectorAll(".filter-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        activeFilter = btn.dataset.filter;
        render();
      });
    });

    document.getElementById("task-search").addEventListener("input", e => {
      searchQuery = e.target.value.toLowerCase().trim();
      render();
    });

    document.getElementById("task-sort").addEventListener("change", e => {
      sortMode = e.target.value;
      load();
    });

    document.getElementById("bulk-complete-btn")?.addEventListener("click", bulkComplete);
    document.getElementById("bulk-cancel-btn")?.addEventListener("click", () => {
      selectedIds.clear();
      render();
    });
  }

  function escHtml(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  return { init, load, getAll: () => allTasks };
})();
