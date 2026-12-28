window["admin-catalog"] = function (ctx) {
  async function catalogPage() {
    let body = "";
    if (ctx.current === "reports") {
      const d = await ctx.api("/api/admin/reports?" + ctx.query(ctx.current));
      body = `<h2>Review queue</h2><div class="stat-grid">${["open", "resolved", "dismissed"].map((status) => `<div class="panel stat"><strong>${d.counts.find((x) => x.status === status)?.count || 0}</strong><span>${status === "open" ? "Awaiting review" : status}</span></div>`).join("")}</div><p>Only reported excerpts are available. No access to full conversations.</p><form id="moderation-filter" class="toolbar">${ctx.select(
        "Status",
        "status",
        [
          ["", "All statuses"],
          ["open", "Awaiting review"],
          ["resolved", "resolved"],
          ["dismissed", "dismissed"],
        ],
        ctx.filters.reports.status,
      )}${ctx.select(
        "Category",
        "type",
        [
          ["", "All categories"],
          ["message", "Message"],
          ["character", "Character"],
        ],
        ctx.filters.reports.type,
      )}<button class="btn" type="submit">Search</button></form>${ctx.table(["Time", "Category", "Reason", "Status", "Action"], d.reports.map((r) => `<tr><td>${ctx.date(r.created)}</td><td>${ctx.esc(r.target_type)}</td><td>${ctx.userText(r.reason)}</td><td>${r.status === "open" ? "Awaiting review" : ctx.esc(r.status)}</td><td>${ctx.button("report", r.id, "Details")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "appeals") {
      const d = await ctx.api("/api/admin/appeals?" + ctx.query(ctx.current));
      ctx.appeals = d.appeals;
      body = `<h2>User appeals</h2><form id="moderation-filter" class="toolbar">${ctx.select(
        "Status",
        "status",
        [
          ["", "All statuses"],
          ["pending", "Awaiting appeal review"],
          ["upheld", "upheld"],
          ["overturned", "overturned"],
          ["superseded", "superseded"],
        ],
        ctx.filters.appeals.status,
      )}<button class="btn" type="submit">Search</button></form>${ctx.table(["Time", "Category", "Reason", "Status", "Action"], ctx.appeals.map((a) => `<tr><td>${ctx.date(a.created)}</td><td>${ctx.esc(a.target_type)}</td><td>${ctx.userText(a.reason)}</td><td>${a.status === "pending" ? "Awaiting appeal review" : ctx.esc(a.status)}</td><td>${ctx.button("appeal", a.id, "Review appeal")}${ctx.button("report", a.report_id, "Details")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "chat") {
      const health = await ctx.api("/api/admin/health");
      body =
        `<section class="panel"><h2>运行状态 / Service health</h2><p>邮件 / Email: ${health.mailConfigured ? "已配置 / Configured" : "未配置 / Not configured"}</p><p>监控 / Monitor: ${health.monitorStale ? "记录过期 / Stale" : health.monitor?.ok ? "正常 / Healthy" : ctx.esc(health.monitor?.issues?.join(", "))}</p><p>最近备份 / Latest backup: ${ctx.esc(health.monitor?.latestBackup || "暂无 / Unknown")}</p></section>` +
        ctx.operationsPanel(await ctx.api("/api/admin/config"));
    }
    if (ctx.current === "users") {
      const d = await ctx.api("/api/admin/users?" + ctx.query(ctx.current));
      body = `${ctx.filter()}${ctx.table(["Name", "Email", "Role", "Status", "Membership", "Trial usage", "Tokens", "Action"], d.users.map((u) => `<tr><td>${ctx.userText(u.name)}</td><td>${ctx.userText(u.email)}</td><td>${ctx.esc(u.role)}</td><td>${ctx.esc(u.status)}</td><td>${u.chatAccess.subscribed ? "active" : "No active membership"}</td><td>${u.chatAccess.used} / ${u.chatAccess.limit}</td><td>${u.balance}</td><td>${ctx.button("user", u.id, "Details")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "comments") {
      body = await ctx.commentsUI.page();
    }
    if (ctx.current === "previews") {
      body = await ctx.previewsUI.page();
    }
    if (ctx.current === "characters") {
      const d = await ctx.api("/api/admin/characters?" + ctx.query(ctx.current));
      ctx.characters = d.characters;
      ctx.images = d.images;
      body = `<div class="row">${ctx.button("character", "", "Create official character")}</div>${ctx.filter()}${ctx.table(["Portrait", "Name", "Category", "Status", "Persona review status", "30-day conversations / replies", "Sort rank", "Action"], ctx.characters.map((c) => `<tr><td><img class="admin-thumb" src="${ctx.esc(c.image)}" alt=""></td><td>${ctx.userText(c.name)}</td><td>${ctx.esc(c.style)} / ${ctx.esc(c.gender)}</td><td>${ctx.esc(c.status)}</td><td>${ctx.esc(c.persona_status || "draft")}</td><td>${c.conversations30} / ${c.replies30}</td><td>${c.rank}</td><td>${ctx.button("character", c.id, "Edit")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    if (ctx.current === "plans") {
      ctx.plans = (await ctx.api("/api/admin/plans")).plans;
      body = `<p class="notice">Price changes affect new orders only. Existing orders keep their original price and benefits. No recurring payment is automatically collected.</p>${ctx.button("plan", "", "Create plan")}${ctx.table(["Name", "Product type", "Price", "Tokens", "Status", "Action"], ctx.plans.map((p) => `<tr><td>${ctx.userText(p.name)}<br>${ctx.userText(p.id)}</td><td>${p.kind === "tokens" ? "Token pack" : "Subscription"}</td><td>${ctx.money(p.amount, p.currency)}</td><td>${p.tokens}</td><td>${p.active ? "On sale" : "Off sale"}</td><td>${ctx.button("plan", p.id, "Edit")}</td></tr>`).join(""))}`;
    }
    if (ctx.current === "orders") {
      const d = await ctx.api("/api/admin/orders?" + ctx.query(ctx.current));
      body = `<p class="notice">Refund records confirm an external refund; this panel does not transfer money.</p>${ctx.filter()}${ctx.table(["Order", "Customer", "Plan", "Total", "Status", "Dispute", "Action"], d.orders.map((o) => `<tr><td>${ctx.userText(o.id.slice(0, 12))}<br>${ctx.date(o.created)}</td><td>${ctx.userText(o.email)}</td><td>${ctx.userText(o.plan)}</td><td>${ctx.money(o.amount, o.currency)}</td><td>${ctx.esc(o.status)}</td><td>${ctx.esc(o.dispute)}</td><td>${ctx.button("order", o.id, "Details")}</td></tr>`).join(""))}${ctx.pager(d)}`;
    }
    return body;
  }
  return { catalogPage };
};
