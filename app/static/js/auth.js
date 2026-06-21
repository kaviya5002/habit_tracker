/* auth.js — Premium auth: particles, floating labels, ripple, shake, remember me */

const Auth = (() => {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // ── Particle system ───────────────────────────────────────
  function initParticles() {
    const canvas = document.getElementById("auth-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let W, H, particles = [];

    function resize() {
      W = canvas.width  = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }

    function spawn() {
      return {
        x:     Math.random() * W,
        y:     Math.random() * H,
        r:     Math.random() * 1.2 + 0.3,
        vx:    (Math.random() - 0.5) * 0.18,
        vy:    (Math.random() - 0.5) * 0.18,
        alpha: Math.random() * 0.35 + 0.05,
        pulse: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.01,
        hue:   Math.random() < 0.6 ? "0,245,160" : Math.random() < 0.5 ? "0,212,255" : "168,85,247",
      };
    }

    function init() {
      resize();
      particles = Array.from({ length: 60 }, spawn);
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      // Connection lines first (behind dots)
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx   = particles[i].x - particles[j].x;
          const dy   = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(0,245,160,${0.03 * (1 - dist / 120)})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }

      // Dots
      particles.forEach(p => {
        p.pulse += p.speed;
        const a = p.alpha * (0.5 + 0.5 * Math.sin(p.pulse));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue},${a})`;
        ctx.fill();
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -5) p.x = W + 5;
        if (p.x > W + 5) p.x = -5;
        if (p.y < -5) p.y = H + 5;
        if (p.y > H + 5) p.y = -5;
      });

      requestAnimationFrame(draw);
    }

    init();
    draw();
    window.addEventListener("resize", resize);
  }

  // ── Theme toggle (auth page) ──────────────────────────────
  function initAuthTheme() {
    const btn = document.getElementById("auth-theme-toggle");
    if (!btn) return;
    const update = () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      btn.textContent = isDark ? "🌙" : "☀️";
    };
    update();
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next    = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("theme", next);
      update();
    });
  }

  // ── Tab switching ─────────────────────────────────────────
  function initTabs() {
    const titles = {
      login:  { title: "Welcome back",    sub: "Sign in to your FlowAI account" },
      signup: { title: "Create account",  sub: "Start your productivity journey" },
    };
    document.querySelectorAll(".auth-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll(".auth-tab").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        document.querySelectorAll(".auth-form").forEach(f => f.classList.remove("active"));
        document.getElementById(`${tab}-form`).classList.add("active");
        document.getElementById("auth-error").classList.add("hidden");
        document.getElementById("auth-card-title").textContent = titles[tab].title;
        document.getElementById("auth-card-sub").textContent   = titles[tab].sub;
        clearAllErrors();
      });
    });
  }

  // ── Show/hide password ────────────────────────────────────
  function initPasswordToggles() {
    document.querySelectorAll(".pw-toggle").forEach(btn => {
      btn.addEventListener("click", () => {
        const input = document.getElementById(btn.dataset.target);
        if (!input) return;
        const isHidden = input.type === "password";
        input.type = isHidden ? "text" : "password";
        btn.textContent = isHidden ? "🙈" : "👁️";
        btn.style.transform = "scale(1.2)";
        setTimeout(() => btn.style.transform = "", 200);
      });
    });
  }

  // ── Remember me ───────────────────────────────────────────
  function initRememberMe() {
    const cb    = document.getElementById("remember-me");
    const email = document.getElementById("login-email");
    if (!cb || !email) return;
    const saved = localStorage.getItem("remembered_email");
    if (saved) { email.value = saved; cb.checked = true; }
    cb.addEventListener("change", () => {
      if (!cb.checked) localStorage.removeItem("remembered_email");
    });
  }

  // ── Forgot password ───────────────────────────────────────
  function initForgotPassword() {
    document.getElementById("forgot-btn")?.addEventListener("click", () => {
      showError("Password reset is not available in demo mode. Use: test@demo.com / password123");
    });
  }

  // ── Ripple on submit buttons ──────────────────────────────
  function addRipple(btn, e) {
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.6;
    const span = document.createElement("span");
    span.className = "ripple";
    span.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - rect.left - size/2}px;top:${e.clientY - rect.top - size/2}px`;
    btn.appendChild(span);
    span.addEventListener("animationend", () => span.remove());
  }

  // ── Field validation helpers ──────────────────────────────
  function setFieldValid(inputEl, errorId, msg = "") {
    const isValid = !msg;
    inputEl.classList.toggle("valid",   isValid);
    inputEl.classList.toggle("invalid", !isValid);
    const err = document.getElementById(errorId);
    if (err) { err.textContent = msg; err.classList.toggle("hidden", isValid); }
  }

  function clearAllErrors() {
    document.querySelectorAll(".float-group input").forEach(i => i.classList.remove("valid","invalid"));
    document.querySelectorAll(".float-error").forEach(e => e.classList.add("hidden"));
    document.getElementById("auth-error").classList.add("hidden");
  }

  function showError(msg) {
    const el = document.getElementById("auth-error");
    el.textContent = msg;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 6000);
  }

  function shakeForm(formId) {
    const form = document.getElementById(formId);
    form.classList.remove("shake");
    void form.offsetWidth;
    form.classList.add("shake");
    form.addEventListener("animationend", () => form.classList.remove("shake"), { once: true });
  }

  // ── Password strength ─────────────────────────────────────
  function initStrengthMeter() {
    const input = document.getElementById("signup-password");
    const bar   = document.getElementById("pw-strength-bar");
    const label = document.getElementById("pw-strength-label");
    if (!input || !bar) return;
    input.addEventListener("input", () => {
      const pw = input.value;
      bar.className = "pw-strength-fill";
      if (!pw) { label.textContent = ""; return; }
      let score = 0;
      if (pw.length >= 6)  score++;
      if (pw.length >= 10) score++;
      if (/[A-Z]/.test(pw)) score++;
      if (/[0-9]/.test(pw)) score++;
      if (/[^A-Za-z0-9]/.test(pw)) score++;
      if (score <= 1) { bar.classList.add("weak");   label.textContent = "Weak"; }
      else if (score <= 3) { bar.classList.add("medium"); label.textContent = "Medium"; }
      else { bar.classList.add("strong"); label.textContent = "Strong 💪"; }
    });
  }

  // ── Live email validation ─────────────────────────────────
  function initLiveValidation() {
    const loginEmail = document.getElementById("login-email");
    loginEmail?.addEventListener("blur", () => {
      if (!loginEmail.value) return;
      setFieldValid(loginEmail, "lg-email-error",
        EMAIL_RE.test(loginEmail.value) ? "" : "Enter a valid email address.");
    });

    const sgEmail = document.getElementById("signup-email");
    sgEmail?.addEventListener("blur", () => {
      if (!sgEmail.value) return;
      setFieldValid(sgEmail, "sg-email-error",
        EMAIL_RE.test(sgEmail.value) ? "" : "Enter a valid email address.");
    });

    const sgName = document.getElementById("signup-name");
    sgName?.addEventListener("blur", () => {
      if (!sgName.value) return;
      setFieldValid(sgName, "sg-name-error",
        sgName.value.trim().length >= 2 ? "" : "Name must be at least 2 characters.");
    });
  }

  // ── Set button loading state ──────────────────────────────
  function setLoading(btnId, loading) {
    const btn     = document.getElementById(btnId);
    const textEl  = btn?.querySelector(".btn-text");
    const arrowEl = btn?.querySelector(".submit-arrow");
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle("loading", loading);
    if (textEl)  textEl.textContent  = loading ? "Please wait..." : (btnId === "login-btn" ? "Sign In" : "Create Account");
    if (arrowEl) arrowEl.style.opacity = loading ? "0" : "1";
  }

  // ── Login ─────────────────────────────────────────────────
  async function handleLogin(e) {
    e.preventDefault();
    addRipple(document.getElementById("login-btn"), e);

    const email    = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const remember = document.getElementById("remember-me")?.checked;

    let valid = true;
    if (!EMAIL_RE.test(email)) {
      setFieldValid(document.getElementById("login-email"), "lg-email-error", "Enter a valid email address.");
      valid = false;
    } else {
      setFieldValid(document.getElementById("login-email"), "lg-email-error", "");
    }
    if (!password) {
      setFieldValid(document.getElementById("login-password"), "lg-pw-error", "Password is required.");
      valid = false;
    } else {
      setFieldValid(document.getElementById("login-password"), "lg-pw-error", "");
    }
    if (!valid) { shakeForm("login-form"); return; }

    setLoading("login-btn", true);
    try {
      const data = await Api.post("/auth/login", { email, password });
      if (remember) localStorage.setItem("remembered_email", email);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user",  JSON.stringify(data.user));
      App.enterApp(data.user);
    } catch (err) {
      shakeForm("login-form");
      showError(err.message || "Invalid email or password.");
    } finally {
      setLoading("login-btn", false);
    }
  }

  // ── Signup ────────────────────────────────────────────────
  async function handleSignup(e) {
    e.preventDefault();
    addRipple(document.getElementById("signup-btn"), e);

    const name     = document.getElementById("signup-name").value.trim();
    const email    = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;

    let valid = true;
    if (name.length < 2) {
      setFieldValid(document.getElementById("signup-name"), "sg-name-error", "Name must be at least 2 characters.");
      valid = false;
    } else { setFieldValid(document.getElementById("signup-name"), "sg-name-error", ""); }

    if (!EMAIL_RE.test(email)) {
      setFieldValid(document.getElementById("signup-email"), "sg-email-error", "Enter a valid email address.");
      valid = false;
    } else { setFieldValid(document.getElementById("signup-email"), "sg-email-error", ""); }

    if (password.length < 6 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setFieldValid(document.getElementById("signup-password"), "sg-pw-error", "Min 6 chars with letters and numbers.");
      valid = false;
    } else { setFieldValid(document.getElementById("signup-password"), "sg-pw-error", ""); }

    if (!valid) { shakeForm("signup-form"); return; }

    setLoading("signup-btn", true);
    try {
      const data = await Api.post("/auth/signup", { name, email, password });
      localStorage.setItem("token", data.token);
      localStorage.setItem("user",  JSON.stringify(data.user));
      App.enterApp(data.user);
    } catch (err) {
      shakeForm("signup-form");
      if (err.fields) {
        Object.entries(err.fields).forEach(([key, msg]) => {
          const map = { name: ["signup-name","sg-name-error"], email: ["signup-email","sg-email-error"], password: ["signup-password","sg-pw-error"] };
          if (map[key]) setFieldValid(document.getElementById(map[key][0]), map[key][1], msg);
        });
      } else {
        showError(err.message || "Signup failed. Please try again.");
      }
    } finally {
      setLoading("signup-btn", false);
    }
  }

  // ── Logout ────────────────────────────────────────────────
  async function logout() {
    try { await Api.post("/auth/logout"); } catch (_) {}
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    App.showAuth();
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    initParticles();
    initAuthTheme();
    initTabs();
    initPasswordToggles();
    initRememberMe();
    initForgotPassword();
    initStrengthMeter();
    initLiveValidation();

    document.getElementById("login-form")?.addEventListener("submit",  handleLogin);
    document.getElementById("signup-form")?.addEventListener("submit", handleSignup);
    document.getElementById("logout-btn")?.addEventListener("click",   logout);
  }

  return { init, logout };
})();
