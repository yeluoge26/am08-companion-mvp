(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const key = () => crypto.randomUUID();
  const date = (s) =>
    `<span translate="no" data-locale-date="${esc(s)}">${new Date(s).toLocaleString(window.CandyI18n.locale)}</span>`;
  const money = (v, c = "USD") =>
    `<span translate="no" data-locale-money="${v}" data-currency="${esc(c)}">${new Intl.NumberFormat(window.CandyI18n.locale, { style: "currency", currency: c }).format(v / 10 ** new Intl.NumberFormat("en", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits)}</span>`;
  let me = null,
    csrf = null,
    renderId = 0;
  const can = (p) => !!(me?.staff?.permissions.includes("*") || me?.staff?.permissions.includes(p));
  const landing = () => (can("metrics.read") ? "metrics" : can("reports.read") ? "reports" : "users");
  const roleLabels = {
    superadmin: "Super administrator",
    operations: "Operations",
    reviewer: "Reviewer",
    finance: "Finance",
    support: "Support",
  };
  async function api(url, options = {}) {
    const headers = {
      "Content-Type": "application/json",
      "X-Admin-Context": "1",
      ...options.headers,
    };
    if (csrf) headers["X-CSRF-Token"] = csrf;
    const r = await fetch(url, {
      ...options,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const d = await r.json();
    if (!r.ok) {
      if (r.status === 401) {
        me = null;
        csrf = null;
        location.hash = "login";
      }
      throw Error(d.error || "Request failed");
    }
    if (d.csrf) csrf = d.csrf;
    return d;
  }
  async function refresh() {
    const d = await api("/api/admin/me");
    me = d.user;
    csrf = d.csrf;
    return d;
  }
  function toast(message) {
    $("#toast").textContent = message;
    $("#toast").classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 4000);
  }
  function modal(title, content) {
    $("#modal").innerHTML =
      `<button class="close" data-action="close-modal" aria-label="Close">×</button><h2>${esc(title)}</h2>${content}`;
    $("#modal").showModal();
  }
  function login() {
    return `<section class="auth panel"><h1>Administrator sign in</h1><p class="muted">Use your operator account to manage the platform.</p><form id="admin-login" class="stack"><label class="form-field">Email<input name="email" type="email" autocomplete="username" required></label><label class="form-field">Password<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><p class="form-error" role="alert"></p><button class="btn" type="submit">Log in</button></form></section>`;
  }
  function shell(content) {
    const scroll = document.querySelector("#ops-menu")?.scrollTop || 0;
    $("#app").innerHTML =
      `<header class="admin-header"><a class="brand" href="/admin/">AM08 <span>Administration</span></a><div class="row"><select id="language-select" aria-label="Language / 语言" translate="no"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="ko">한국어</option></select>${me ? `<span translate="no">${esc(me.name)}</span><span>${roleLabels[me.staff?.role] || ""}</span><button class="btn secondary small" data-action="security">Change password</button><button class="btn secondary small" data-action="logout">Log out</button>` : ""}</div></header><main class="admin-main">${content}</main>`;
    document.querySelector("#promo-form [name=kind]")?.dispatchEvent(new Event("change",{bubbles:true}));
    const menu = document.querySelector("#ops-menu");
    if (menu && innerWidth > 900) {
      menu.scrollTop = scroll;
      const link = menu.querySelector("a.active");
      if (link) {
        const y = link.getBoundingClientRect().top - menu.getBoundingClientRect().top;
        if (y < 48 || y > menu.clientHeight - 44) menu.scrollTop += y - menu.clientHeight / 2;
      }
    }
    wire();
    window.CandyI18n.apply();
  }
  async function render() {
    const rid = ++renderId;
    try {
      if (!me) {
        if (location.hash !== "#login") history.replaceState(null, "", "/admin/#login");
        shell(login());
        return;
      }
      const section = location.hash.startsWith("#admin/") ? location.hash.slice(7) : landing();
      const content = await adminUI.page(section);
      if (rid === renderId) shell(content);
    } catch (e) {
      if (rid === renderId)
        shell(
          me
            ? `<p role="alert">${esc(e.message)}</p><button class="btn" data-action="retry">Try again</button>`
            : login(),
        );
    }
  }
  function operationsPanel({ config: c, stats: s, budgetUsage, providerConfigured }) {
    return `<section class="panel section"><h2>Chat operations</h2><p class="notice">${providerConfigured ? "AI provider configured" : "AI provider not configured"}</p><form id="operations-form" class="stack" data-version="${c.version}"><div class="grid-two">${[
      ["chatEnabled", "Enable companion chat"],
      ["streamEnabled", "Enable streaming"],
      ["memoryEnabled", "Enable long-term memory"],
      ["quotaEnabled", "Enable free message limit"],
      ["betaMode", "Beta mode"],
      ["preferReviewed", "Prioritize reviewed personas"],
    ]
      .map(
        ([k, label]) =>
          `<label class="checkline"><input type="checkbox" name="${k}" ${c[k] ? "checked" : ""}><span>${label}</span></label>`,
      )
      .join(
        "",
      )}<label class="form-field">Free lifetime messages<input name="freeMessageLimit" type="number" min="0" max="1000" value="${c.freeMessageLimit}" required></label><label class="form-field">Chat model<input name="model" value="${esc(c.model)}" required></label><label class="form-field">Maximum output tokens<input name="maxOutputTokens" type="number" min="64" max="4096" value="${c.maxOutputTokens}" required></label><label class="form-field">Recent context messages<input name="contextMessages" type="number" min="2" max="60" value="${c.contextMessages}" required></label></div><fieldset><legend>模型预算 / Model budget</legend><p>按配置费率估算，不等同供应商账单。未知用量按预留上限计入；UTC 每日重置。今日 $${((budgetUsage?.micros || 0) / 1e6).toFixed(4)}，估算调用 ${budgetUsage?.estimatedCalls || 0}。</p><label><input type="checkbox" name="budget_enabled" ${c.budget.enabled ? "checked" : ""}>启用预算 / Enable budget</label>${[
      ["platformDailyUsd", "平台每日美元上限"],
      ["userDailyUsd", "每用户每日美元上限"],
      ["maxConcurrent", "全局并发上限"],
      ["inputUsdPerMillion", "每百万输入 token 美元估算"],
      ["outputUsdPerMillion", "每百万输出 token 美元估算"],
    ]
      .map(
        ([k, l]) =>
          `<label class="form-field">${l}<input type="number" step="any" min="0" name="budget_${k}" value="${c.budget[k]}" required></label>`,
      )
      .join(
        "",
      )}<label>计价模型 / Priced model<input name="budget_priceModel" value="${esc(c.budget.priceModel)}" required></label></fieldset><fieldset><legend>Feature switches</legend>${Object.entries(
      c.features,
    )
      .map(
        ([k, v]) =>
          `<label class="checkline"><input type="checkbox" name="feature_${k}" ${v ? "checked" : ""}><span>${k}</span></label>`,
      )
      .join(
        "",
      )}</fieldset><label class="form-field">Safe replacement reply<textarea name="outputFallback" maxlength="500" required>${esc(c.outputFallback)}</textarea></label><label class="form-field">Companion instructions<textarea name="systemPrompt" maxlength="3000">${esc(c.systemPrompt)}</textarea></label><p class="muted">Only completed free replies count. Failures release the reservation. Member chat is subject to the configured model budget and capacity limits. Changes apply to new requests.</p><p class="form-error" role="alert"></p><button class="btn" type="submit">Save operations settings</button></form><div class="stat-grid">${[
      ["Successful replies", s.completed],
      ["Failed replies", s.failed],
      ["Pending replies", s.pending],
      ["Users with memory", s.memoryUsers],
      ["Input tokens", s.inputTokens],
      ["Output tokens", s.outputTokens],
    ]
      .map(([label, n]) => `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`)
      .join("")}</div></section>`;
  }
  const adminUI = window.createAdminUI({
    api,
    esc,
    money,
    date,
    modal,
    toast,
    render,
    refresh,
    operationsPanel,
    can,
  });
  function wire() {
    $("#operations-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget,
        b = $("button[type=submit]", f);
      b.disabled = true;
      try {
        const body = Object.fromEntries(new FormData(f));
        for (const k of [
          "chatEnabled",
          "streamEnabled",
          "memoryEnabled",
          "quotaEnabled",
          "betaMode",
          "preferReviewed",
        ])
          body[k] = f.elements[k].checked;
        for (const k of ["freeMessageLimit", "maxOutputTokens", "contextMessages"]) body[k] = Number(body[k]);
        body.budget = {
          enabled: f.elements.budget_enabled.checked,
          priceModel: f.elements.budget_priceModel.value,
        };
        for (const k of [
          "platformDailyUsd",
          "userDailyUsd",
          "maxConcurrent",
          "inputUsdPerMillion",
          "outputUsdPerMillion",
        ])
          body.budget[k] = Number(f.elements["budget_" + k].value);
        body.features = Object.fromEntries(
          ["shorts", "collection", "premium", "wallet", "createCharacter", "voice", "image"].map((k) => [
            k,
            f.elements["feature_" + k].checked,
          ]),
        );
        body.version = Number(f.dataset.version);
        await api("/api/admin/config", { method: "PUT", body });
        await render();
        toast("Operations settings saved");
      } catch (err) {
        $(".form-error", f).textContent = err.message;
      } finally {
        b.disabled = false;
      }
    });
    $("#admin-login")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget,
        b = f.querySelector("button");
      b.disabled = true;
      try {
        await api("/api/auth/admin-login", {
          method: "POST",
          body: Object.fromEntries(new FormData(f)),
        });
        await refresh();
        location.hash = "admin/" + landing();
      } catch (err) {
        if (err.message === "Authenticator code or recovery code required" && !f.elements.code)
          f.insertAdjacentHTML(
            "beforeend",
            '<label>Authenticator or recovery code<input name="code" autocomplete="one-time-code" maxlength="64" required></label>',
          );
        f.querySelector(".form-error").textContent = err.message;
      } finally {
        b.disabled = false;
      }
    });
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const action = b.dataset.action,
      cid = b.dataset.id;
    try {
      if (action.startsWith("manage-")) {
        await adminUI.click(action, b);
        return;
      }
      if (action === "close-modal") {
        $("#modal").close();
        return;
      }
      if (action === "mfa") {
        const status = await api("/api/admin/self/mfa/status");
        modal(
          "管理员二次验证 / Two-factor authentication",
          `<p>${status.enabled ? "已启用 / Enabled" : "未启用 / Not enabled"}</p><form id="staff-mfa" data-mode="${status.enabled ? "disable" : "setup"}" class="stack"><label>当前密码 / Current password<input name="password" type="password" required autocomplete="current-password"></label>${status.enabled ? '<label>验证码 / Code<input name="code" required autocomplete="one-time-code"></label>' : ""}<p class="form-error" role="alert"></p><button class="btn">${status.enabled ? "关闭二次验证 / Disable" : "设置验证器 / Set up"}</button></form>`,
        );
        return;
      }
      if (action === "security") {
        modal(
          "Change password",
          '<form id="staff-self-password" class="stack"><label>Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label>New password<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p class="form-error" role="alert"></p><button class="btn" type="submit">Save changes</button></form>',
        );
        return;
      }
      if (action === "retry") {
        await render();
        return;
      }
      if (action === "logout") {
        await api("/api/auth/logout", { method: "POST", body: {} });
        me = null;
        csrf = null;
        location.hash = "login";
        await render();
        return;
      }
      if (action === "settle-order") {
        modal(
          "Confirm external settlement",
          `<p>Only confirm after payment has been verified outside this application. This action grants membership and tokens once.</p><label class="form-field">Receipt or reason<input id="settle-reason" maxlength="200" required></label><button class="btn" data-action="confirm-settle" data-id="${cid}">Confirm settlement</button>`,
        );
        return;
      }
      if (action === "confirm-settle") {
        const reason = $("#settle-reason").value.trim();
        if (!reason) throw Error("Enter a receipt or verification reason");
        await api("/api/admin/orders/" + cid + "/settle", {
          method: "POST",
          body: { reason },
        });
        $("#modal").close();
        await render();
        return;
      }
      if (action === "adjust-credits") {
        modal(
          "Adjust token balance",
          `<div class="stack"><label class="form-field">Adjustment<input id="credit-delta" type="number" value="100"></label><label class="form-field">Reason<input id="credit-reason" maxlength="200"></label><button class="btn" data-action="confirm-credit" data-id="${cid}" data-key="${key()}">Record adjustment</button></div>`,
        );
        return;
      }
      if (action === "confirm-credit") {
        await api("/api/admin/credits", {
          method: "POST",
          headers: { "Idempotency-Key": b.dataset.key },
          body: {
            userId: cid,
            delta: Number($("#credit-delta").value),
            reason: $("#credit-reason").value,
          },
        });
        $("#modal").close();
        await render();
        toast("Adjustment recorded");
        return;
      }
    } catch (err) {
      toast(err.message);
      b.disabled = false;
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "staff-mfa") return;
    e.preventDefault();
    const f = e.target,
      b = f.querySelector("button");
    b.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(f)),
        mode = f.dataset.mode,
        d = await api("/api/admin/self/mfa/" + mode, { method: "POST", body });
      if (mode === "setup") {
        f.dataset.mode = "enable";
        f.insertAdjacentHTML(
          "afterbegin",
          `<p>将密钥添加到验证器，再输入当前验证码。密钥仅用于本次设置，请勿分享。</p><code translate="no">${esc(d.secret)}</code><label>验证码 / Code<input name="code" pattern="[0-9]{6}" required autocomplete="one-time-code"></label>`,
        );
        b.textContent = "确认启用 / Enable";
      } else {
        modal(
          "二次验证 / 2FA",
          d.recoveryCodes
            ? `<p>已启用。请离线保存恢复码（每码仅可用一次），然后重新登录。当前验证码已使用，请等待下一个验证码。</p><pre translate="no">${esc(d.recoveryCodes.join("\n"))}</pre><a href="/admin/">重新登录 / Sign in</a>`
            : '<p>已关闭，请重新登录。</p><a href="/admin/">Sign in</a>',
        );
        me = null;
        csrf = null;
      }
    } catch (err) {
      $(".form-error", f).textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.getAttribute("id") !== "staff-self-password") return;
    e.preventDefault();
    const f = e.target,
      b = f.querySelector("button");
    b.disabled = true;
    try {
      await api("/api/admin/self/password", {
        method: "POST",
        body: Object.fromEntries(new FormData(f)),
      });
      $("#modal").close();
      me = null;
      csrf = null;
      location.hash = "login";
      await render();
      toast("Password changed. Sign in again.");
    } catch (err) {
      $(".form-error", f).textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });
  window.addEventListener("hashchange", render);
  (async () => {
    try {
      await window.CandyI18n.ready;
      await refresh();
      await render();
    } catch (err) {
      shell(
        `<p role="alert">${esc(err.message)}</p><button class="btn" data-action="retry">Try again</button>`,
      );
    }
  })();
})();
