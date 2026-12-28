window.adminModerationActions = async function (ctx, action, b, oid) {
  if (action === "manage-report") {
    const r = (await ctx.api("/api/admin/reports/" + oid)).report;
    ctx.modal(
      "Content reports",
      `<h3>Reported excerpt</h3><p translate="no">${ctx.esc(r.excerpt)}</p><h3>Reason</h3><p translate="no">${ctx.esc(r.reason)}</p>${
        r.status === "open"
          ? ctx.form(
              "report",
              oid,
              r.version,
              ctx.select(
                "Status",
                "status",
                [
                  ["resolved", "resolved"],
                  ["dismissed", "dismissed"],
                ],
                "resolved",
              ) +
                ctx.select(
                  "Content action",
                  "action",
                  [
                    ["none", "No restriction"],
                    ["warn", "Warn author"],
                    ["hide", r.target_type === "message" ? "Hide message" : "Take character offline"],
                  ],
                  "none",
                ) +
                ctx.area("Resolution note", "resolution", "") +
                "<p>Hiding a message also clears this character’s learned memory. Appeals do not restore cleared memory.</p>",
            )
          : `<p translate="no">${ctx.esc(r.resolution)}</p><p>${ctx.esc(r.decision?.action || "none")} · <span>${r.decision?.active ? "active" : "Withdrawn"}</span></p>`
      }<h3>Review history</h3>${ctx.table(["Time", "Actor", "Action", "Details"], r.history.map((h) => `<tr><td>${ctx.date(h.created)}</td><td>${ctx.userText(h.actor)}</td><td>${ctx.esc(h.event)}</td><td>${ctx.userText(JSON.parse(h.detail).resolution || "")}</td></tr>`).join(""))}`,
    );
    return;
  }
  if (action === "manage-appeal") {
    const a = ctx.appeals.find((x) => x.id === oid);
    if (!a) return;
    const r = (await ctx.api("/api/admin/reports/" + a.report_id)).report;
    ctx.modal(
      "Review appeal",
      `<h3>Reported excerpt</h3><p translate="no">${ctx.esc(r.excerpt)}</p><h3>Original decision</h3><p translate="no">${ctx.esc(r.resolution)}</p><h3>Appeal reason</h3><p translate="no">${ctx.esc(a.reason)}</p>${
        a.status === "pending"
          ? ctx.form(
              "appeal",
              a.id,
              a.version,
              ctx.select(
                "Status",
                "status",
                [
                  ["upheld", "upheld"],
                  ["overturned", "overturned"],
                ],
                "upheld",
              ) +
                ctx.area("Resolution note", "resolution", "") +
                "<p>Overturning withdraws this restriction, or reopens a dismissed report. Other active restrictions remain.</p>",
            )
          : `<p translate="no">${ctx.esc(a.resolution)}</p>`
      }`,
    );
    return;
  }
};
