/* reports.js — Overview, Daily, Weekly, Trends tabs + CSV export */

const Reports = (() => {
  let charts = {};
  let activeTab = "overview";
  let cachedSummary = null;

  const CHART_DEFAULTS = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    animation: { duration: 600, easing: "easeOutQuart" },
  };

  function cc() {
    const s = getComputedStyle(document.documentElement);
    return {
      accent:  s.getPropertyValue("--accent").trim()      || "#00f5a0",
      blue:    s.getPropertyValue("--neon-blue").trim()   || "#00d4ff",
      purple:  s.getPropertyValue("--neon-purple").trim() || "#a855f7",
      orange:  s.getPropertyValue("--neon-orange").trim() || "#f97316",
      text2:   s.getPropertyValue("--text-2").trim()      || "#94a3b8",
      border:  s.getPropertyValue("--border").trim()      || "rgba(255,255,255,0.08)",
    };
  }

  // ── Chart builders ────────────────────────────────────────

  function buildBar(id, labels, datasets, existing, opts = {}) {
    const ctx = document.getElementById(id);
    if (!ctx) return existing;
    existing?.destroy();
    const c = cc();
    return new Chart(ctx, {
      type: "bar",
      data: { labels, datasets },
      options: {
        ...CHART_DEFAULTS, ...opts,
        scales: {
          x: { grid: { color: c.border }, ticks: { color: c.text2, font: { size: 11 } }, ...(opts.xOpts || {}) },
          y: { grid: { color: c.border }, ticks: { color: c.text2, font: { size: 11 }, stepSize: 1 }, beginAtZero: true, ...(opts.yOpts || {}) },
        }
      }
    });
  }

  function buildLine(id, labels, datasets, existing, opts = {}) {
    const ctx = document.getElementById(id);
    if (!ctx) return existing;
    existing?.destroy();
    const c = cc();
    return new Chart(ctx, {
      type: "line",
      data: { labels, datasets },
      options: {
        ...CHART_DEFAULTS, ...opts,
        elements: { point: { radius: 2, hoverRadius: 5 } },
        scales: {
          x: { grid: { color: c.border }, ticks: { color: c.text2, font: { size: 10 }, maxTicksLimit: 10 } },
          y: { grid: { color: c.border }, ticks: { color: c.text2, font: { size: 11 } }, beginAtZero: true, ...(opts.yOpts || {}) },
        }
      }
    });
  }

  function buildDoughnut(id, labels, data, colors, existing) {
    const ctx = document.getElementById(id);
    if (!ctx) return existing;
    existing?.destroy();
    const c = cc();
    return new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [{ data, backgroundColor: colors.map(x => `${x}88`), borderColor: colors, borderWidth: 2 }]
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: {
          legend: { display: true, position: "bottom", labels: { color: c.text2, font: { size: 11 }, padding: 12, boxWidth: 12 } }
        },
        cutout: "65%",
      }
    });
  }

  function barDataset(data, color, label = "") {
    return { label, data, backgroundColor: data.map((_, i) => i === data.length - 1 ? color : `${color}66`), borderColor: color, borderWidth: 1, borderRadius: 5 };
  }

  function lineDataset(data, color, label = "") {
    return { label, data, borderColor: color, backgroundColor: `${color}18`, borderWidth: 2, fill: true, tension: 0.4 };
  }

  // ── Score ring (SVG) ──────────────────────────────────────

  function updateScoreRing(score, ringId, numId, hintId) {
    const fill = document.getElementById(ringId);
    const num  = document.getElementById(numId);
    const hint = document.getElementById(hintId);
    if (!fill || !num) return;
    const r    = parseFloat(fill.getAttribute("r"));
    const circ = 2 * Math.PI * r;
    fill.style.strokeDasharray  = circ;
    fill.style.strokeDashoffset = circ * (1 - score / 100);
    num.textContent = score;
    if (hint) hint.textContent =
      score >= 80 ? "Excellent! 🚀" : score >= 60 ? "Great work! 💪" :
      score >= 40 ? "Keep going! ⚡" : "Let's get started!";
  }

  // ── Animated progress bars ────────────────────────────────

  function renderProgressBars(containerId, items) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!items.length) { el.innerHTML = `<p class="text-muted" style="padding:16px 0;font-size:.85rem">No data yet.</p>`; return; }
    el.innerHTML = items.map(item => `
      <div class="progress-bar-item">
        <div class="pb-header">
          <span class="pb-label">${escHtml(item.label)}</span>
          <span class="pb-value">${item.valueLabel}</span>
        </div>
        <div class="pb-track">
          <div class="pb-fill" data-pct="${item.pct}" style="background:${item.color};width:0%"></div>
        </div>
        ${item.sub ? `<div class="pb-sub">${item.sub}</div>` : ""}
      </div>`).join("");
    // Animate after paint
    requestAnimationFrame(() => {
      el.querySelectorAll(".pb-fill").forEach(bar => {
        setTimeout(() => { bar.style.width = `${bar.dataset.pct}%`; }, 80);
      });
    });
  }

  // ── Habit heatmap (dashboard) ─────────────────────────────

  function renderHabitHeatmap(heatmap) {
    const el = document.getElementById("habit-heatmap");
    if (!el) return;
    const max = Math.max(...heatmap.map(d => d.count), 1);
    el.innerHTML = heatmap.map(d => {
      const alpha = d.count === 0 ? 0 : 0.15 + (d.count / max) * 0.85;
      return `<div class="heatmap-cell-lg" style="background:rgba(0,245,160,${alpha.toFixed(2)})" title="${d.date}: ${d.count} habits"></div>`;
    }).join("");
  }

  // ── CSV export ────────────────────────────────────────────

  function exportCSV(summary) {
    if (!summary) return;
    const t = summary.tasks, h = summary.habits, tm = summary.time;
    const rows = [
      ["Metric", "Value"],
      ["Total Tasks", t.total],
      ["Completed Tasks", t.completed],
      ["Pending Tasks", t.pending],
      ["Overdue Tasks", t.overdue],
      ["Completion Rate %", t.completion_rate],
      ["High Priority", t.priority_distribution.high],
      ["Medium Priority", t.priority_distribution.medium],
      ["Low Priority", t.priority_distribution.low],
      ["Total Habits", h.total],
      ["Habits Done Today", h.completed_today],
      ["Top Streak (days)", h.top_streak],
      ["Focus Today (hrs)", tm.today_hours],
      ["Focus This Week (hrs)", tm.week_hours],
      ["Productivity Score", summary.productivity_score],
    ];
    const csv  = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `flowai-report-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    App.toast("Report exported as CSV 📊", "success");
  }

  // ── Tab switching ─────────────────────────────────────────

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".report-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".report-panel").forEach(p => p.classList.toggle("active", p.id === `rp-${tab}`));
    if (tab === "daily")   loadDaily();
    if (tab === "weekly")  loadWeekly();
    if (tab === "trends")  loadTrends();
  }

  // ── Load functions ────────────────────────────────────────

  async function load() {
    try {
      const data = await Api.get("/reports/summary");
      cachedSummary = data;
      updateDashboard(data);
      if (activeTab === "overview") updateOverview(data);
    } catch (_) { App.toast("Failed to load reports", "error"); }
  }

  async function loadDaily() {
    try {
      const d = await Api.get("/reports/daily");
      renderDaily(d);
    } catch (_) { App.toast("Failed to load daily report", "error"); }
  }

  async function loadWeekly() {
    try {
      const d = await Api.get("/reports/weekly");
      renderWeekly(d);
    } catch (_) { App.toast("Failed to load weekly report", "error"); }
  }

  async function loadTrends() {
    try {
      const d = await Api.get("/reports/trends");
      renderTrends(d);
    } catch (_) { App.toast("Failed to load trends", "error"); }
  }

  // ── Dashboard update ──────────────────────────────────────

  function updateDashboard(d) {
    const t = d.tasks, h = d.habits, tm = d.time;
    setText("stat-total-tasks",     t.total);
    setText("stat-completed",       t.completed);
    setText("stat-overdue",         t.overdue);
    setText("stat-streak",          h.top_streak);
    setText("stat-completion-rate", `${t.completion_rate}% done`);
    setText("stat-pending",         `${t.pending} pending`);
    setText("stat-habits-today",    `${h.completed_today} habits today`);
    setText("stat-time-today",      `${tm.today_hours}h`);
    setText("stat-time-week",       `${tm.week_hours}h this week`);
    updateScoreRing(d.productivity_score, "score-ring-fill", "stat-score", "stat-score-label");

    // Upcoming tasks
    const tasks    = Tasks.getAll().filter(t => !t.completed).slice(0, 5);
    const miniList = document.getElementById("upcoming-tasks");
    if (miniList) {
      miniList.innerHTML = tasks.length
        ? tasks.map(t => `
          <div class="task-mini-item">
            <div class="task-mini-dot" style="background:${t.priority==="high"?"#ef4444":t.priority==="medium"?"#f59e0b":"#00f5a0"}"></div>
            <span class="task-mini-title">${escHtml(t.title)}</span>
            ${t.due_date ? `<span class="task-mini-due">${t.due_date}</span>` : ""}
            <span class="task-mini-priority priority-${t.priority}">${t.priority}</span>
          </div>`).join("")
        : `<p class="text-muted" style="font-size:.85rem;padding:8px 0">All caught up! 🎉</p>`;
    }

    const wc = t.weekly_completions || [];
    charts.weekly   = buildBar("weekly-chart", wc.map(w => w.date.slice(5)), [barDataset(wc.map(w => w.count), cc().accent)], charts.weekly);
    charts.priority = buildDoughnut("priority-chart", ["High","Medium","Low"],
      [t.priority_distribution.high, t.priority_distribution.medium, t.priority_distribution.low],
      ["#ef4444","#f59e0b", cc().accent], charts.priority);
    renderHabitHeatmap(h.heatmap || []);
  }

  // ── Overview tab ──────────────────────────────────────────

  function updateOverview(d) {
    const t = d.tasks, tm = d.time;
    const wc = t.weekly_completions || [];
    const c  = cc();

    charts.rWeekly   = buildBar("report-weekly-chart", wc.map(w => w.date.slice(5)), [barDataset(wc.map(w => w.count), c.accent)], charts.rWeekly);
    charts.rPriority = buildDoughnut("report-priority-chart", ["High","Medium","Low"],
      [t.priority_distribution.high, t.priority_distribution.medium, t.priority_distribution.low],
      ["#ef4444","#f59e0b", c.accent], charts.rPriority);

    // Category doughnut
    const catDist = t.category_distribution || {};
    const catKeys = Object.keys(catDist);
    const catColors = ["#6366f1","#00f5a0","#00d4ff","#f97316","#a855f7","#f59e0b"];
    charts.rCategory = buildDoughnut("report-category-chart", catKeys, catKeys.map(k => catDist[k]),
      catColors.slice(0, catKeys.length), charts.rCategory);

    // Time chart
    const td = tm.daily_breakdown || wc;
    charts.time = buildBar("report-time-chart", td.map(d => d.date.slice(5)),
      [barDataset(td.map(d => d.seconds !== undefined ? +(d.seconds/3600).toFixed(2) : 0), c.blue)], charts.time);

    // Summary grid
    document.getElementById("report-summary").innerHTML = [
      { label: "Total Tasks",        value: t.total },
      { label: "Completed",          value: t.completed },
      { label: "Completion Rate",    value: `${t.completion_rate}%` },
      { label: "Overdue",            value: t.overdue },
      { label: "Total Habits",       value: d.habits.total },
      { label: "Done Today",         value: d.habits.completed_today },
      { label: "Top Streak",         value: `${d.habits.top_streak} 🔥` },
      { label: "Focus Today",        value: `${tm.today_hours}h` },
      { label: "Focus This Week",    value: `${tm.week_hours}h` },
      { label: "Productivity Score", value: `${d.productivity_score}/100` },
    ].map(i => `<div class="summary-item"><span class="summary-value">${i.value}</span><span class="summary-label">${i.label}</span></div>`).join("");
  }

  // ── Daily tab ─────────────────────────────────────────────

  function renderDaily(d) {
    updateScoreRing(d.score, "daily-score-ring", "daily-score-num", "daily-score-hint");
    setText("daily-date",        new Date(d.date).toLocaleDateString("en-US", { weekday:"long", month:"long", day:"numeric" }));
    setText("daily-tasks-done",  d.tasks.completed_today);
    setText("daily-focus-hours", `${d.focus.today_hours}h`);
    setText("daily-habits-rate", `${d.habits.rate}%`);
    setText("daily-habits-done", `${d.habits.done}/${d.habits.total}`);

    const taskDelta  = d.tasks.delta;
    const focusDelta = d.focus.delta_seconds;
    setText("daily-tasks-delta", taskDelta  >= 0 ? `↑ ${taskDelta} vs yesterday`  : `↓ ${Math.abs(taskDelta)} vs yesterday`);
    setText("daily-focus-delta", focusDelta >= 0 ? `↑ ${fmt(focusDelta)} vs yesterday` : `↓ ${fmt(Math.abs(focusDelta))} vs yesterday`);
    document.getElementById("daily-tasks-delta")?.classList.toggle("positive", taskDelta >= 0);
    document.getElementById("daily-focus-delta")?.classList.toggle("positive", focusDelta >= 0);

    // Hourly chart — only show hours 6am–11pm
    const hourly = d.focus.hourly_breakdown.filter(h => parseInt(h.hour) >= 6 && parseInt(h.hour) <= 23);
    charts.dailyHourly = buildBar("daily-hourly-chart",
      hourly.map(h => `${h.hour}:00`),
      [barDataset(hourly.map(h => +(h.seconds/60).toFixed(1)), cc().blue, "Minutes")],
      charts.dailyHourly, { yOpts: { title: { display: true, text: "Minutes", color: cc().text2 } } });

    // Habit progress bars
    renderProgressBars("daily-habit-bars", d.habits.details.map(h => ({
      label:      h.name,
      pct:        h.done ? 100 : 0,
      valueLabel: h.done ? "✓ Done" : "Pending",
      color:      h.done ? h.color : "var(--border)",
      sub:        `🔥 ${h.streak} day streak`,
    })));

    // Urgent tasks
    const urgentEl = document.getElementById("daily-urgent-tasks");
    if (urgentEl) {
      urgentEl.innerHTML = d.tasks.pending_urgent.length
        ? d.tasks.pending_urgent.map(t => `
          <div class="task-mini-item">
            <div class="task-mini-dot" style="background:${t.priority==="high"?"#ef4444":"#f59e0b"}"></div>
            <span class="task-mini-title">${escHtml(t.title)}</span>
            <span class="task-mini-due">${t.due}</span>
            <span class="task-mini-priority priority-${t.priority}">${t.priority}</span>
          </div>`).join("")
        : `<p class="text-muted" style="font-size:.85rem;padding:8px 0">No urgent tasks! 🎉</p>`;
    }
  }

  // ── Weekly tab ────────────────────────────────────────────

  function renderWeekly(d) {
    const tw = d.this_week, lw = d.last_week, cmp = d.comparison;
    const c  = cc();

    // Comparison cards
    const compareEl = document.getElementById("weekly-compare");
    if (compareEl) {
      compareEl.innerHTML = [
        { label: "Tasks Completed", tw: tw.tasks_completed, lw: lw.tasks_completed, delta: cmp.tasks_delta, unit: "" },
        { label: "Focus Hours",     tw: tw.focus_hours,     lw: lw.focus_hours,     delta: cmp.focus_delta, unit: "h" },
        { label: "Habit Check-ins", tw: tw.habit_checks,    lw: lw.habit_checks,    delta: cmp.habits_delta, unit: "" },
      ].map(item => `
        <div class="compare-item">
          <div class="compare-label">${item.label}</div>
          <div class="compare-values">
            <div class="compare-val this"><span>${item.tw}${item.unit}</span><small>This week</small></div>
            <div class="compare-arrow ${item.delta >= 0 ? "up" : "down"}">${item.delta >= 0 ? "↑" : "↓"} ${Math.abs(item.delta)}${item.unit}</div>
            <div class="compare-val last"><span>${item.lw}${item.unit}</span><small>Last week</small></div>
          </div>
        </div>`).join("");
    }

    // Tasks comparison chart
    const labels = tw.daily_tasks.map(d => d.date.slice(5));
    charts.wCompare = buildBar("weekly-compare-chart", labels, [
      { ...barDataset(tw.daily_tasks.map(d => d.count), c.accent, "This week"), borderRadius: 4 },
      { ...barDataset(lw.daily_tasks.map(d => d.count), `${c.accent}55`, "Last week"), borderRadius: 4 },
    ], charts.wCompare, { opts: { plugins: { legend: { display: true } } } });

    // Focus comparison chart
    charts.wFocus = buildBar("weekly-focus-chart", labels, [
      { ...barDataset(tw.daily_focus.map(d => d.hours), c.blue, "This week"), borderRadius: 4 },
      { ...barDataset(lw.daily_focus.map(d => d.hours), `${c.blue}55`, "Last week"), borderRadius: 4 },
    ], charts.wFocus);

    // Habit consistency bars
    renderProgressBars("weekly-habit-bars", d.habit_consistency.map(h => ({
      label:      h.name,
      pct:        h.rate,
      valueLabel: `${h.this_week}/7 days (${h.rate}%)`,
      color:      h.color,
      sub:        `🔥 ${h.streak} streak · ${h.total_completions} total`,
    })));
  }

  // ── Trends tab ────────────────────────────────────────────

  function renderTrends(d) {
    const labels = d.daily.map(x => x.date.slice(5));
    const ra     = d.rolling_avg;
    const c      = cc();

    charts.tTasks = buildLine("trend-tasks-chart", labels, [
      lineDataset(d.daily.map(x => x.tasks),       `${c.accent}88`, "Daily"),
      { ...lineDataset(ra.tasks, c.accent, "7-day avg"), fill: false, borderWidth: 2.5 },
    ], charts.tTasks, { opts: { plugins: { legend: { display: true } } } });

    charts.tFocus = buildLine("trend-focus-chart", labels, [
      lineDataset(d.daily.map(x => x.focus_hours), `${c.blue}88`, "Daily"),
      { ...lineDataset(ra.focus_hours, c.blue, "7-day avg"), fill: false, borderWidth: 2.5 },
    ], charts.tFocus);

    charts.tHabits = buildLine("trend-habits-chart", labels, [
      lineDataset(d.daily.map(x => x.habit_rate),  `${c.purple}88`, "Daily %"),
      { ...lineDataset(ra.habit_rate, c.purple, "7-day avg"), fill: false, borderWidth: 2.5 },
    ], charts.tHabits, { yOpts: { max: 100 } });
  }

  // ── Helpers ───────────────────────────────────────────────

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function fmt(secs) {
    if (secs < 60)   return `${secs}s`;
    if (secs < 3600) return `${Math.floor(secs/60)}m`;
    return `${(secs/3600).toFixed(1)}h`;
  }

  function escHtml(s) {
    return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }

  function rebuildCharts() { load(); }

  // ── Init ──────────────────────────────────────────────────

  function init() {
    document.querySelectorAll(".report-tab").forEach(btn =>
      btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
    document.getElementById("export-csv-btn")?.addEventListener("click", () => exportCSV(cachedSummary));
  }

  return { init, load, rebuildCharts };
})();
