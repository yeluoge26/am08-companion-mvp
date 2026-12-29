window["admin-controls"] = function (ctx) {
  async function controlsPage() {
    let body = "";
    if (ctx.current === "payments") return window.paymentPage(ctx);
    if (ctx.current === "marketing") return window.promoPage(ctx);
    if (ctx.current === "commerce") return window.commerceDashboard(ctx);
    if (ctx.current === "safety") {
      const [d, c] = await Promise.all([
        ctx.api("/api/admin/safety/rules?" + ctx.query(ctx.current)),
        ctx.api("/api/admin/safety/config"),
      ]);
      ctx.safetyRules = d.rules;
      ctx.safetyConfig = c.config;
      body = `<h2>Content safety rules</h2><p>Only enabled rules block messages. An empty rule list blocks nothing.</p><p>Input and output rules are configured separately. This is literal matching, not semantic review.</p><p><span>Keyword protection:</span> <span>${ctx.safetyConfig.keywords ? "Enabled" : "Disabled"}</span> · <span>Blacklist protection:</span> <span>${ctx.safetyConfig.blacklist ? "Enabled" : "Disabled"}</span></p>${ctx.button("safety-config", "", "Safety settings")}${ctx.button("safety-rule", "", "Create safety rule")}${ctx.button("safety-test", "", "Test rules")}${ctx.button("safety-import", "", "Import rules")}${ctx.button("safety-export", "", "Export rules")}${ctx.button("safety-baseline", "", "Load baseline rules")}${ctx.button("safety-advanced-baseline", "", "Load combination starter rules")}<form id="safety-filter" class="toolbar">${ctx.field("Search", "q", ctx.filters.safety.q, "search", 'maxlength="200"')}${ctx.select(
        "Rule type",
        "kind",
        [
          ["", "All categories"],
          ["keyword", "Keyword"],
          ["user", "User ID blacklist"],
          ["email", "Email blacklist"],
          ["combination", "Combination rule"],
          ["exception", "Scoped exception"],
        ],
        ctx.filters.safety.kind,
      )}<button class="btn" type="submit">Search</button></form>${ctx.table(["Rule label", "Scope", "Rule type", "Value", "Matching mode", "Status", "Action"], ctx.safetyRules.map((r) => `<tr><td>${ctx.userText(r.label)}</td><td>${ctx.esc(r.scope)}</td><td>${ctx.esc(r.kind)}</td><td>${ctx.userText(["combination", "exception"].includes(r.kind) ? JSON.parse(r.value).key || JSON.parse(r.value).target : r.value)}</td><td>${ctx.esc(r.mode)}</td><td>${r.enabled ? "Enabled" : "Disabled"}</td><td>${ctx.button("safety-rule", r.id, "Edit")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "hits") {
      const d = await ctx.api("/api/admin/safety/hits?" + ctx.query(ctx.current));
      body = `<h2>Safety hit records</h2><p>Blocked inputs are not saved as chat messages and use no quota or tokens. Original text is not recorded here.</p><form id="safety-filter" class="toolbar">${ctx.field("User ID", "user", ctx.filters.hits.user, "text", 'maxlength="64"')}<button class="btn" type="submit">Search</button></form>${ctx.table(["Time", "Direction", "User ID", "Matched rules", "Rule version"], d.hits.map((h) => `<tr><td>${ctx.date(h.created)}</td><td>${ctx.esc(h.direction)}</td><td>${ctx.userText(h.user_id || "—")}</td><td>${h.matched.map((r) => `${ctx.userText(r.label)} (${ctx.esc(r.kind)} · v${r.version} · <span>${r.outcome === "exception" ? "Exception applied" : "Blocked"}</span>)`).join("<br>")}</td><td>${h.config_version}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "metrics") {
      const data = await ctx.api("/api/admin/metrics?" + new URLSearchParams(ctx.metricsFilter));
      ctx.metricsFilter = { from: data.range.from, to: data.range.to };
      body =
        window.renderMetrics({ data, esc: ctx.esc }) +
        `<h2>Invitation cohorts</h2><p>First redemption within the selected date range; retention uses completed UTC days.</p>${ctx.table(["Batch", "Redeemed users", "D1", "D7", "D30"], (data.inviteCohorts || []).map((c) => `<tr><td>${ctx.userText(c.batch)}</td><td>${c.redeemedUsers}</td>${c.periods.map((p) => `<td>${p.rate === null ? "—" : (p.rate * 100).toFixed(1) + "%"} (${p.returned}/${p.eligible})</td>`).join("")}</tr>`).join(""))}`;
    }
    if (ctx.current === "overview") {
      const [s, cfg, a] = await Promise.all([
        ctx.api("/api/admin/summary"),
        ctx.api("/api/admin/config"),
        ctx.api("/api/admin/audit"),
      ]);
      body = `<div class="stat-grid">${[
        ["Users", s.users],
        ["Characters", s.characters],
        ["Conversations", s.conversations],
        ["Pending orders", s.pendingOrders],
        ["Successful replies", cfg.stats.completed],
        ["Failed replies", cfg.stats.failed],
      ]
        .map(([l, n]) => `<div class="panel stat"><strong>${n}</strong><span>${l}</span></div>`)
        .join(
          "",
        )}</div><section class="panel"><h2>Audit trail</h2>${ctx.table(["Time", "Action", "Target"], a.events.map((e) => `<tr><td>${ctx.date(e.created)}</td><td>${ctx.esc(e.action)}</td><td>${ctx.userText(e.target)}</td></tr>`).join(""))}</section>`;
    }
    if (ctx.current === "growth") {
      ctx.growth = (await ctx.api("/api/admin/relationship-rules")).config;
      body = `<p class="notice">Only successful replies earn experience. Daily caps apply per user and character in UTC. Existing levels never decrease; new thresholds apply on the next successful reply. Badges are decorative.</p>${ctx.button("growth", "", "Edit growth rules")}${ctx.table(["Status", "Experience per successful reply", "Daily experience cap"], `<tr><td>${ctx.growth.enabled ? "active" : "Off sale"}</td><td>${ctx.growth.xpPerReply}</td><td>${ctx.growth.dailyCap}</td></tr>`)}${ctx.table(["Level", "Experience", "Name", "Badge"], ctx.growth.levels.map((l) => `<tr><td>${l.level}</td><td>${l.xp}</td><td>${ctx.userText(l.name)}</td><td>${ctx.userText(l.badge)}</td></tr>`).join(""))}`;
    }
    if (ctx.current === "pricing") {
      ctx.rules = (await ctx.api("/api/admin/pricing-rules")).rules;
      body = `<p class="notice">call_second controls the per-second digital-human price; also configure capacity and budget under Digital human calls. Image generation remains unavailable.</p>${ctx.table(["Action", "Tokens", "Status", "Action"], ctx.rules.map((r) => `<tr><td>${ctx.esc(r.action)}</td><td>${r.cost}</td><td>${r.active ? "active" : "Off sale"}</td><td>${ctx.button("rule", r.action, "Edit")}</td></tr>`).join(""))}`;
    }
    return body;
  }
  return { controlsPage };
};
