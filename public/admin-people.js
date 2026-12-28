window["admin-people"] = function (ctx) {
  async function peoplePage() {
    let body = "";
    if (ctx.current === "feedback") {
      const d = await ctx.api(
        "/api/admin/feedback?" + new URLSearchParams({ page: ctx.feedbackPage, status: ctx.feedbackStatus }),
      );
      body = `<h2>用户反馈 / Feedback</h2><p>${d.total} 条 / records · 第 ${ctx.feedbackPage} 页 / page</p><form id="feedback-filter" class="toolbar">${ctx.select(
        "状态 / Status",
        "status",
        [
          ["", "全部 / All"],
          ["open", "待处理 / Open"],
          ["in_progress", "处理中 / In progress"],
          ["resolved", "已解决 / Resolved"],
        ],
        ctx.feedbackStatus,
      )}<button class="btn">筛选 / Filter</button></form><nav>${ctx.feedbackPage > 1 ? `<button class="btn" data-feedback-page="${ctx.feedbackPage - 1}">上一页 / Previous</button>` : ""}${ctx.feedbackPage * 50 < d.total ? `<button class="btn" data-feedback-page="${ctx.feedbackPage + 1}">下一页 / Next</button>` : ""}</nav>${
        d.items
          .map(
            (x) =>
              `<form class="feedback-admin panel section" data-id="${ctx.esc(x.id)}" data-version="${x.version}"><small>${ctx.esc(x.category)} · ${ctx.esc(x.user_id)} · ${ctx.esc(x.character_id || "")}</small><p>${ctx.esc(x.content)}</p>${ctx.select(
                "处理状态 / Status",
                "status",
                [
                  ["open", "待处理 / Open"],
                  ["in_progress", "处理中 / In progress"],
                  ["resolved", "已解决 / Resolved"],
                ],
                x.status,
              )}${ctx.area("回复用户 / Reply", "reply", x.reply, 2000)}${ctx.reason()}<p class="form-error" role="alert"></p>${ctx.can("feedback.write") ? '<button class="btn">保存并回复 / Save reply</button>' : ""}</form>`,
          )
          .join("") || "<p>暂无反馈 / No feedback</p>"
      }`;
    }
    if (ctx.current === "invites") {
      const d = await ctx.api("/api/admin/invite-codes?" + ctx.query(ctx.current)),
        cohort = await ctx.api("/api/admin/invite-codes/cohorts");
      ctx.inviteCodes = d.codes;
      body = `<h2>Invitation codes</h2>${ctx.button("invite", "", "Generate invitation codes")}${ctx.button("invite-export", "", "Export CSV")}<form id="invite-filter" class="toolbar">${ctx.field("Batch", "batch", ctx.filters.invites.batch)}<button class="btn" type="submit">Search</button></form>${ctx.table(["Code", "Batch", "Membership days", "Tokens", "Used / limit", "Expiry", "Status", "Action"], d.codes.map((c) => `<tr><td>${ctx.userText(c.code)}</td><td>${ctx.userText(c.batch)}</td><td>${c.days}</td><td>${c.tokens}</td><td>${c.used} / ${c.max_uses}</td><td>${ctx.date(c.expires)}</td><td>${c.enabled ? "Enabled" : "Disabled"}</td><td>${ctx.button("invite-toggle", c.id, "Edit")}${ctx.button("invite-records", c.id, "Redemptions")}</td></tr>`).join(""))}${ctx.pager(d)}<h2>Invitation cohorts</h2><p>Retention is measured from first redemption in each batch, using completed UTC days.</p>${ctx.table(["Batch", "Redeemed users", "D1", "D7", "D30"], cohort.cohorts.map((c) => `<tr><td>${ctx.userText(c.batch)}</td><td>${c.redeemedUsers}</td>${c.periods.map((p) => `<td>${p.rate === null ? "—" : (p.rate * 100).toFixed(1) + "%"} (${p.returned}/${p.eligible})</td>`).join("")}</tr>`).join(""))}`;
    }
    if (ctx.current === "staff") {
      const d = await ctx.api("/api/admin/staff?q=" + encodeURIComponent(ctx.staffQuery));
      ctx.staff = d.staff;
      ctx.staffRoles = d.roles;
      body = `<form id="staff-filter" class="toolbar">${ctx.field("Search", "q", ctx.staffQuery, "search", 'maxlength="200"')}<button class="btn" type="submit">Search</button></form><p>Up to 100 matching accounts. Search by name or email.</p>${ctx.button("staff", "", "Create staff account")}${ctx.table(["Name", "Email", "Role", "Status", "Action"], ctx.staff.map((u) => `<tr><td>${ctx.userText(u.name)}</td><td>${ctx.userText(u.email)}</td><td>${ctx.roles[u.role]}</td><td>${u.status}</td><td>${ctx.button("staff", u.id, "Edit")}${ctx.button("staff-password", u.id, "Reset password")}${ctx.button("staff-sessions", u.id, "Revoke sessions")}</td></tr>`).join(""))}`;
    }
    if (ctx.current === "audit") {
      const [a, b] = await Promise.all([ctx.api("/api/admin/access-audit"), ctx.api("/api/admin/audit")]);
      body = `<h2>Access audit</h2><p>Latest 200 requests. Request bodies and passwords are never recorded.</p>${ctx.table(["Time", "Actor", "Role", "Method", "Path", "Status"], a.events.map((e) => `<tr><td>${ctx.date(e.created)}</td><td>${ctx.userText(e.actor || "—")}</td><td>${ctx.roles[e.staff_role] || "—"}</td><td>${ctx.esc(e.method)}</td><td>${ctx.esc(e.path)}</td><td>${e.status}</td></tr>`).join(""))}<h2>Audit trail</h2>${ctx.table(["Time", "Actor", "Action", "Target", "Details"], b.events.map((e) => `<tr><td>${ctx.date(e.created)}</td><td>${ctx.userText(e.actor)}</td><td>${ctx.esc(e.action)}</td><td>${ctx.userText(e.target)}</td><td>${ctx.userText(typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail))}</td></tr>`).join(""))}`;
    }
    return body;
  }
  return { peoplePage };
};
