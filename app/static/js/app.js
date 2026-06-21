/* app.js — Orchestrator: routing, transitions, ripple, stagger, spinners, theme */

const App = (() => {
  let currentView  = "dashboard";
  let toastTimer   = null;

  // View order determines slide direction
  const VIEW_ORDER = ["dashboard", "tasks", "habits", "reports", "timer", "chat"];

  // ── Loading overlay ───────────────────────────────────────
  function showLoading(msg = "Loading...") {
    let el = document.getElementById("loading-overlay");
    if (!el) {
      el = document.createElement("div");
      el.id = "loading-overlay";
      el.className = "loading-overlay";
      el.innerHTML = `<div class="spinner-ring lg"></div><div class="loading-text">${msg}</div>`;
      document.body.appendChild(el);
    } else {
      el.querySelector(".loading-text").textContent = msg;
      el.classList.remove("hidden");
    }
  }

  function hideLoading() {
    document.getElementById("loading-overlay")?.classList.add("hidden");
  }

  // ── Ripple effect on buttons ──────────────────────────────
  function addRipple(e) {
    const btn  = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.5;
    const x    = e.clientX - rect.left - size / 2;
    const y    = e.clientY - rect.top  - size / 2;
    const span = document.createElement("span");
    span.className = "ripple";
    span.style.cssText = `width:${size}px;height:${size}px;left:${x}px;top:${y}px`;
    btn.appendChild(span);
    span.addEventListener("animationend", () => span.remove());
  }

  function initRipple() {
    document.querySelectorAll(".btn-primary").forEach(btn => {
      btn.addEventListener("click", addRipple);
    });
  }

  // ── Stagger card entrance (IntersectionObserver) ──────────
  function initStagger() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry, i) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add("card-visible"), i * 60);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });

    document.querySelectorAll(".stat-card, .card").forEach(el => {
      el.classList.add("card-stagger");
      observer.observe(el);
    });
  }

  // Re-run stagger after dynamic content renders
  function staggerNewCards(container) {
    if (!container) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry, i) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add("card-visible"), i * 50);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05 });

    container.querySelectorAll(".task-card, .habit-card").forEach(el => {
      el.classList.add("card-stagger");
      observer.observe(el);
    });
  }

  // ── Theme ─────────────────────────────────────────────────
  function initTheme() {
    const saved = localStorage.getItem("theme") || "dark";
    applyTheme(saved);
    document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
    document.getElementById("theme-toggle-mobile").addEventListener("click", toggleTheme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const icon = theme === "dark" ? "☀️" : "🌙";
    document.getElementById("theme-icon").textContent = icon;
    document.getElementById("theme-toggle-mobile").textContent = icon;
    localStorage.setItem("theme", theme);
    if (document.getElementById("app-screen").classList.contains("active")) {
      setTimeout(() => Reports.rebuildCharts(), 50);
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  }

  // ── Toast ─────────────────────────────────────────────────
  function toast(msg, type = "success") {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className   = `toast ${type}`;
    el.classList.remove("hidden");
    // Double rAF ensures transition fires after display:flex
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.classList.add("hidden"), 400);
    }, 3000);
  }

  // ── Modals ────────────────────────────────────────────────
  function initModals() {
    document.querySelectorAll(".modal-close, [data-modal]").forEach(el => {
      el.addEventListener("click", () => {
        const id = el.dataset.modal;
        if (id) closeModal(id);
      });
    });
    document.querySelectorAll(".modal-overlay").forEach(overlay => {
      overlay.addEventListener("click", e => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });
  }

  function closeModal(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    const modal = overlay.querySelector(".modal");
    if (modal) {
      modal.style.animation = "modalOut 0.2s ease forwards";
      setTimeout(() => {
        overlay.classList.add("hidden");
        modal.style.animation = "";
      }, 180);
    } else {
      overlay.classList.add("hidden");
    }
  }

  // ── View transitions ──────────────────────────────────────
  function initNav() {
    document.querySelectorAll(".nav-item").forEach(item => {
      item.addEventListener("click", () => {
        switchView(item.dataset.view);
        closeSidebar();
      });
    });
  }

  function switchView(view) {
    if (view === currentView) return;

    const prevIdx = VIEW_ORDER.indexOf(currentView);
    const nextIdx = VIEW_ORDER.indexOf(view);
    const dir     = nextIdx > prevIdx ? "right" : "left";

    // Hide current
    const current = document.getElementById(`view-${currentView}`);
    if (current) current.classList.remove("active");

    currentView = view;

    // Show next with directional animation
    const next = document.getElementById(`view-${view}`);
    if (next) {
      next.classList.add("active");
      const animClass = `view-enter-${dir}`;
      next.classList.remove("view-enter-left", "view-enter-right", "view-enter-fade");
      // Force reflow
      void next.offsetWidth;
      next.classList.add(animClass);
      next.addEventListener("animationend", () => next.classList.remove(animClass), { once: true });
    }

    // Update nav
    document.querySelectorAll(".nav-item").forEach(i => i.classList.toggle("active", i.dataset.view === view));

    // Lazy-load
    if (view === "tasks")   Tasks.load();
    if (view === "habits")  Habits.load();
    if (view === "reports") Reports.load();
    if (view === "timer")   Timer.load();
    if (view === "chat")    Chat.load();
  }

  // ── Mobile sidebar ────────────────────────────────────────
  function initMobileSidebar() {
    const sidebar   = document.getElementById("sidebar");
    const overlay   = document.getElementById("sidebar-overlay");
    const hamburger = document.getElementById("hamburger");
    hamburger.addEventListener("click", () => {
      sidebar.classList.toggle("open");
      overlay.classList.toggle("active");
    });
    overlay.addEventListener("click", closeSidebar);
  }

  function closeSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-overlay").classList.remove("active");
  }

  // ── Greeting ──────────────────────────────────────────────
  function updateGreeting(user) {
    const hour = new Date().getHours();
    const time = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
    document.getElementById("greeting-time").textContent = time;
    document.getElementById("greeting-name").textContent = user.name.split(" ")[0];
    document.getElementById("user-name").textContent     = user.name;
    document.getElementById("user-avatar").textContent   = user.name[0].toUpperCase();
    document.getElementById("header-date").textContent   =
      new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  }

  // ── Notifications ─────────────────────────────────────────
  function requestNotifications() {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }

  function scheduleReminder() {
    if (Notification.permission !== "granted") return;
    const now  = new Date();
    const next = new Date(now);
    next.setHours(9, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    setTimeout(() => {
      new Notification("FlowAI Reminder 🚀", { body: "Time to check your tasks and habits for today!" });
      scheduleReminder();
    }, next - now);
  }

  // ── App entry / exit ──────────────────────────────────────
  function enterApp(user) {
    document.getElementById("auth-screen").classList.remove("active");
    const appScreen = document.getElementById("app-screen");
    appScreen.classList.add("active");
    appScreen.style.animation = "fadeIn 0.4s ease";

    updateGreeting(user);
    switchView("dashboard");
    Promise.all([Tasks.load(), Habits.load()]).then(() => {
      Reports.load();
      // Stagger dashboard cards after data loads
      setTimeout(() => initStagger(), 200);
    });
    requestNotifications();
    scheduleReminder();
  }

  function showAuth() {
    document.getElementById("app-screen").classList.remove("active");
    const auth = document.getElementById("auth-screen");
    auth.classList.add("active");
    auth.style.animation = "fadeIn 0.35s ease";
  }

  // ── Auto-login ────────────────────────────────────────────
  async function tryAutoLogin() {
    const token = localStorage.getItem("token");
    const user  = JSON.parse(localStorage.getItem("user") || "null");
    if (!token || !user) return showAuth();
    showLoading("Signing you in...");
    try {
      const data = await Api.get("/auth/me");
      hideLoading();
      enterApp(data.user);
    } catch (_) {
      hideLoading();
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      showAuth();
    }
  }

  // ── Bootstrap ─────────────────────────────────────────────
  function init() {
    initTheme();
    initModals();
    initNav();
    initMobileSidebar();
    initRipple();
    Auth.init();
    Tasks.init();
    Habits.init();
    Timer.init();
    Reports.init();
    Chat.init();
    tryAutoLogin();
  }

  document.addEventListener("DOMContentLoaded", init);

  return { enterApp, showAuth, toast, showLoading, hideLoading, staggerNewCards };
})();
