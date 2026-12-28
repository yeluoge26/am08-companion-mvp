window["admin-actions"] = function (ctx) {
  async function click(action, b) {
    const oid = b.dataset.id;
    if (action.startsWith("manage-safety-")) return window.adminSafetyActions(ctx, action, b, oid);
    if (["manage-report", "manage-appeal"].includes(action))
      return window.adminModerationActions(ctx, action, b, oid);
    if (
      ["manage-plan", "manage-order", "manage-cancel-order", "manage-refund", "manage-dispute"].includes(
        action,
      )
    )
      return window.adminCommerceActions(ctx, action, b, oid);
    if (action === "manage-invite") {
      ctx.modal(
        "Generate invitation codes",
        ctx.form(
          "invite",
          "",
          1,
          ctx.field(
            "Batch",
            "batch",
            "beta-" + new Date().toISOString().slice(0, 10),
            "text",
            'required maxlength="100"',
          ) +
            ctx.field("Count", "count", 50, "number", 'required min="1" max="500"') +
            ctx.field("Membership days", "days", 30, "number", 'required min="1" max="3650"') +
            ctx.field("Tokens", "tokens", 100, "number", 'required min="0" max="100000"') +
            ctx.field("Maximum uses per code", "max_uses", 1, "number", 'required min="1" max="10000"') +
            ctx.field("Expiry", "expires", "", "datetime-local", "required") +
            ctx.area("Note", "note", "", 500),
        ),
      );
      return;
    }
    if (action === "manage-invite-toggle") {
      const c = ctx.inviteCodes.find((c) => c.id === oid);
      ctx.modal(
        "Invitation codes",
        ctx.form("invite-toggle", oid, c.version, ctx.check("Enabled", "enabled", c.enabled)),
      );
      return;
    }
    if (action === "manage-invite-export") {
      const d = await ctx.api(
          "/api/admin/invite-codes/export?batch=" + encodeURIComponent(ctx.filters.invites.batch),
        ),
        url = URL.createObjectURL(new Blob([d.csv], { type: "text/csv;charset=utf-8" })),
        a = document.createElement("a");
      a.href = url;
      a.download = d.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return;
    }
    if (action === "manage-invite-records") {
      const d = await ctx.api("/api/admin/invite-codes/" + oid + "/redemptions");
      ctx.modal(
        "Redemptions",
        ctx.table(
          ["Email", "Membership days", "Tokens", "Expiry", "Time"],
          d.redemptions
            .map(
              (r) =>
                `<tr><td>${ctx.userText(r.email)}</td><td>${r.days}</td><td>${r.tokens}</td><td>${ctx.date(r.expires)}</td><td>${ctx.date(r.created)}</td></tr>`,
            )
            .join(""),
        ),
      );
      return;
    }
    if (action === "manage-staff") {
      const u = ctx.staff.find((x) => x.id === oid) || { role: "support", status: "active" };
      ctx.modal(
        "Staff accounts",
        ctx.form(
          "staff",
          oid,
          u.version,
          ctx.field("Name", "name", u.name || "", "text", 'required maxlength="60"') +
            ctx.field("Email", "email", u.email || "", "email", oid ? "readonly" : "required") +
            (!oid
              ? ctx.field(
                  "Initial password",
                  "password",
                  "",
                  "password",
                  'required minlength="12" maxlength="128" autocomplete="new-password"',
                )
              : "") +
            ctx.select(
              "Role",
              "role",
              Object.keys(ctx.staffRoles).map((r) => [r, ctx.roles[r]]),
              u.role,
            ) +
            ctx.select(
              "Status",
              "status",
              [
                ["active", "active"],
                ["disabled", "Disabled"],
              ],
              u.status,
            ),
        ),
      );
      return;
    }
    if (action === "manage-staff-password") {
      ctx.modal(
        "Reset password",
        ctx.form(
          "staff-password",
          oid,
          1,
          ctx.field(
            "New password",
            "password",
            "",
            "password",
            'required minlength="12" maxlength="128" autocomplete="new-password"',
          ),
        ),
      );
      return;
    }
    if (action === "manage-staff-sessions") {
      ctx.modal(
        "Revoke sessions",
        ctx.form("staff-sessions", oid, 1, "<p>All sessions for this user will be signed out.</p>"),
      );
      return;
    }
    if (action === "manage-growth") {
      ctx.modal(
        "Edit growth rules",
        ctx.form(
          "growth",
          "",
          ctx.growth.version,
          ctx.check("Enable relationship growth", "enabled", ctx.growth.enabled) +
            ctx.field(
              "Experience per successful reply",
              "xpPerReply",
              ctx.growth.xpPerReply,
              "number",
              'min="0" max="100" required',
            ) +
            ctx.field(
              "Daily experience cap",
              "dailyCap",
              ctx.growth.dailyCap,
              "number",
              'min="0" max="1000" required',
            ) +
            ctx.growth.levels
              .map(
                (l) =>
                  `<fieldset><legend>Lv.${l.level}</legend>${ctx.field("Experience", "xp" + l.level, l.xp, "number", l.level === 1 ? "readonly" : 'min="1" max="1000000" required')}${ctx.field("Name", "name" + l.level, l.name, "text", 'maxlength="40" required')}${ctx.field("Badge", "badge" + l.level, l.badge, "text", 'maxlength="40" required')}${ctx.area("Relationship prompt", "promptHint" + l.level, l.promptHint || "", 300)}</fieldset>`,
              )
              .join(""),
        ),
      );
      return;
    }
    if (action === "manage-rule") {
      const r = ctx.rules.find((x) => x.action === oid);
      ctx.modal(
        "Token consumption rules",
        ctx.form(
          "rule",
          oid,
          r.version,
          ctx.field("Tokens", "cost", r.cost, "number", 'min="1" max="100000" required') +
            ctx.check("Enable consumption rule", "active", r.active),
        ),
      );
      return;
    }
    if (action === "manage-page") {
      ctx.filters[ctx.current].page = Number(oid);
      await ctx.render();
      return;
    }
    if (action === "manage-user") {
      const d = await ctx.api("/api/admin/users/" + oid),
        u = d.user;
      ctx.modal(
        "User details",
        `<p>${ctx.userText(u.email)} · ${ctx.esc(u.role)}</p><p>Age confirmation: ${u.adult_confirmed ? "Self-confirmed" : "Not separately recorded"} · Source: ${ctx.userText(u.source)}</p><p>Tokens: ${d.balance} · ${d.access.subscribed ? "active" : "No active membership"}</p>${
          u.role === "admin"
            ? "<p>Use staff management for employee accounts</p>"
            : ctx.form(
                "user",
                oid,
                u.version,
                ctx.field("Name", "name", u.name, "text", 'required maxlength="60"') +
                  ctx.select(
                    "Account status",
                    "status",
                    [
                      ["active", "active"],
                      ["suspended", "suspended"],
                    ],
                    u.status,
                  ) +
                  ctx.area("Operator note", "note", u.note),
              )
        }<div class="toolbar">${u.role === "user" ? ctx.button("sessions", oid, "Revoke sessions") : ""}${ctx.can("credits.write") && u.role === "user" ? `<button class="btn secondary small" data-action="adjust-credits" data-id="${oid}">Adjust token balance</button>` : ""}</div><h3>Recent orders</h3>${ctx.table(["Order", "Total", "Status"], d.orders.map((o) => `<tr><td>${ctx.userText(o.id.slice(0, 12))}</td><td>${ctx.money(o.amount, o.currency)}</td><td>${ctx.esc(o.status)}</td></tr>`).join(""))}<h3>Token history</h3>${ctx.table(["Date", "Change", "Reason"], d.ledger.map((l) => `<tr><td>${ctx.date(l.created)}</td><td>${l.delta}</td><td>${ctx.userText(l.reason)}</td></tr>`).join(""))}`,
      );
      return;
    }
    if (action === "manage-sessions") {
      ctx.modal(
        "Revoke sessions",
        ctx.form("sessions", oid, 1, "<p>All sessions for this user will be signed out.</p>"),
      );
      return;
    }
    if (action === "manage-character") {
      const c = ctx.characters.find((x) => x.id === oid) || {
        id: "",
        age: 25,
        style: "Realistic",
        gender: "female",
        status: "draft",
        rank: 0,
        settings: {},
        image: ctx.images[0]?.image,
      };
      ctx.modal(
        c.id ? "Edit official character" : "Create official character",
        ctx.form(
          "character",
          c.id,
          c.version,
          `<div class="grid-two">${ctx.field("Name", "name", c.name || "", "text", 'required maxlength="60"')}${ctx.field("Age", "age", c.age, "number", 'min="18" max="100" required')}${ctx.select(
            "Style",
            "style",
            [
              ["Realistic", "Realistic"],
              ["Anime", "Anime"],
              ["Illustration", "Illustration"],
              ["Other", "Other"],
            ],
            c.style,
          )}${ctx.select(
            "Gender",
            "gender",
            [
              ["female", "female"],
              ["male", "male"],
              ["other", "other"],
              ["unspecified", "unspecified"],
            ],
            c.gender,
          )}${ctx.select(
            "性取向",
            "orientation",
            [
              ["unspecified", "未说明"],
              ["heterosexual", "异性恋"],
              ["gay", "男同性恋"],
              ["lesbian", "女同性恋"],
              ["bisexual", "双性恋"],
              ["pansexual", "泛性恋"],
              ["asexual", "无性恋"],
              ["other", "其他"],
            ],
            c.settings.orientation || "unspecified",
          )}${ctx.select(
            "Publication status",
            "status",
            [
              ["draft", "draft"],
              ["published", "published"],
              ["archived", "archived"],
            ],
            c.status,
          )}${ctx.field("Sort rank", "rank", c.rank, "number", 'min="-10000" max="10000" required')}</div><label class="form-field">Portrait<select name="image">${ctx.images.map((x) => `<option value="${ctx.esc(x.image)}" ${c.image === x.image ? "selected" : ""} translate="no">${ctx.esc(x.name)}</option>`).join("")}</select></label>${ctx.area("Character description", "description", c.description || "")}${ctx.field("Personality", "personality", c.settings.personality || "Friendly")}${ctx.select(
            "Persona review status",
            "persona_status",
            [
              ["draft", "Draft persona"],
              ["reviewed", "Reviewed persona"],
              ["refined", "Refined persona"],
            ],
            c.persona_status || "draft",
          )}${["background", "personality", "speech", "boundaries"].map((k) => ctx.area("Persona " + k, "persona_" + k, JSON.parse(c.persona_fields || "{}")[k] || "", 600)).join("")}${[1, 2, 3, 4, 5].map((n) => ctx.area("Lv." + n + " · Relationship prompt", "persona_level" + n, JSON.parse(c.persona_fields || "{}")["level" + n] || "", 300)).join("")}${ctx.area("Opening greeting", "greeting", c.greeting || "", 1000)}<p>Structured persona fields take precedence over the legacy prompt when nonempty.</p>${ctx.area("Character persona prompt", "prompt", c.settings.prompt || "", 3000)}${ctx.field("Tags", "tags", c.tags || "", "text", 'maxlength="300"')}${ctx.field("SEO title", "seo_title", c.seo_title || "", "text", 'maxlength="120"')}${ctx.field("SEO description", "seo_description", c.seo_description || "", "text", 'maxlength="300"')}<p class="notice">Archived characters are hidden from discovery and cannot start new replies. Existing conversation history is retained.</p>`,
        ),
      );
      return;
    }
  }
  return { click };
};
