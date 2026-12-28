window["admin-actions"] = function (ctx) {
  async function click(action, b) {
    const oid = b.dataset.id;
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
    if (action === "manage-safety-test") {
      ctx.modal(
        "Test rules",
        `<form id="safety-test-form" class="stack"><p>One message per line, up to 100. Tests use current rules and switches without saving messages or hit records.</p>${ctx.select(
          "Direction",
          "direction",
          [
            ["input", "Input"],
            ["output", "Output"],
          ],
          "input",
        )}${ctx.area("Test messages", "samples", "", 400000)}${ctx.field("User ID", "userId", "", "text", 'maxlength="64"')}${ctx.field("Email", "email", "", "email", 'maxlength="254"')}<p class="form-error" role="alert"></p><button class="btn" type="submit">Run test</button>${ctx.button("safety-samples", "", "Load normal chat samples")}${ctx.button("safety-advanced-samples", "", "Load expanded safe samples")}${ctx.button("safety-adversarial-samples", "", "Load adversarial samples")}<div id="safety-test-result"></div></form>`,
      );
      return;
    }
    if (
      [
        "manage-safety-samples",
        "manage-safety-advanced-samples",
        "manage-safety-adversarial-samples",
      ].includes(action)
    ) {
      const d = await ctx.api(
        action === "manage-safety-samples"
          ? "/api/admin/safety/baseline"
          : "/api/admin/safety/advanced-baseline",
      );
      document.querySelector("#safety-test-form [name=samples]").value = (
        action === "manage-safety-adversarial-samples" ? d.blockedSamples : d.samples
      ).join("\n");
      return;
    }
    if (action === "manage-safety-export") {
      const d = await ctx.api("/api/admin/safety/export"),
        blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "am08-safety-rules.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      ctx.toast("Rules exported");
      return;
    }
    if (
      action === "manage-safety-import" ||
      action === "manage-safety-baseline" ||
      action === "manage-safety-advanced-baseline"
    ) {
      ctx.importPrepared = null;
      let value = "";
      if (action === "manage-safety-baseline" || action === "manage-safety-advanced-baseline") {
        const d = await ctx.api(
          action === "manage-safety-baseline"
            ? "/api/admin/safety/baseline"
            : "/api/admin/safety/advanced-baseline",
        );
        value = JSON.stringify({ format: d.format, version: d.version, rules: d.rules }, null, 2);
      }
      ctx.modal(
        "Import rules",
        `<form id="safety-import-form" class="stack"><p>JSON import adds new rules only. Existing rules are never overwritten. Preview first; any conflict or invalid row prevents all writes.</p><label class="form-field">JSON file<input id="safety-import-file" type="file" accept=".json,application/json"></label>${ctx.area("Rules JSON", "payload", value, 1048576)}${ctx.reason()}<p class="form-error" role="alert"></p><button class="btn" type="submit">Preview import</button><div id="safety-import-result"></div></form>`,
      );
      return;
    }
    if (action === "manage-safety-apply") {
      const f = document.querySelector("#safety-import-form");
      if (!ctx.importPrepared || f.elements.payload.value !== ctx.importPrepared.source)
        throw Error("Preview the import again");
      b.disabled = true;
      try {
        const d = await ctx.api("/api/admin/safety/import", {
          method: "POST",
          body: {
            ...ctx.importPrepared.data,
            preview: false,
            fingerprint: ctx.importPrepared.fingerprint,
            reason: f.elements.reason.value,
          },
        });
        ctx.importPrepared = null;
        document.querySelector("#modal").close();
        await ctx.render();
        ctx.toast("Import completed");
      } catch (e) {
        f.querySelector(".form-error").textContent = e.message;
      } finally {
        b.disabled = false;
      }
      return;
    }
    if (action === "manage-safety-config") {
      ctx.modal(
        "Safety settings",
        ctx.form(
          "safety-config",
          "",
          ctx.safetyConfig.version,
          ctx.check("Enable keyword protection", "keywords", ctx.safetyConfig.keywords) +
            ctx.check("Enable blacklist protection", "blacklist", ctx.safetyConfig.blacklist),
        ),
      );
      return;
    }
    if (action === "manage-safety-rule") {
      const r = ctx.safetyRules.find((x) => x.id === oid) || {
          kind: "keyword",
          mode: "contains",
          enabled: true,
        },
        advanced = ["combination", "exception"].includes(r.kind) ? JSON.parse(r.value) : {};
      const allRules = (await ctx.api("/api/admin/safety/export")).rules,
        targets = allRules
          .filter((x) => x.kind === "combination")
          .map((x) => [
            JSON.parse(x.value).key,
            ctx.esc(x.label) + " (" + ctx.esc(JSON.parse(x.value).key) + ")",
          ]);
      ctx.modal(
        "Content safety rules",
        ctx.form(
          "safety-rule",
          oid,
          r.version,
          ctx.select(
            "Scope",
            "scope",
            [
              ["input", "Input"],
              ["output", "Output"],
              ["both", "Both"],
            ],
            r.scope || "input",
          ) +
            ctx.field("Rule label", "label", r.label || "", "text", 'required maxlength="80"') +
            ctx.select(
              "Rule type",
              "kind",
              [
                ["keyword", "Keyword"],
                ["user", "User ID blacklist"],
                ["email", "Email blacklist"],
                ["combination", "Combination rule"],
                ["exception", "Scoped exception"],
              ],
              r.kind,
            ) +
            `<div data-safety-fields="basic">${ctx.field("Value", "value", advanced.key || advanced.target ? "" : r.value || "", "text", 'required maxlength="200"')}${ctx.select(
              "Matching mode",
              "mode",
              [
                ["contains", "Contains"],
                ["word", "Whole word"],
                ["exact", "Exact match"],
              ],
              r.mode,
            )}</div><div data-safety-fields="combination">${ctx.field("Stable rule key", "ruleKey", advanced.key || "", "text", 'required pattern="[a-z0-9][a-z0-9-]{0,63}"')}${ctx.area("Condition groups", "groups", (advanced.groups || []).map((g) => g.join(" | ")).join("\n"), 6000)}${ctx.select(
              "Term matching",
              "termMatch",
              [
                ["contains", "Contains"],
                ["word", "Whole word"],
              ],
              advanced.match || "contains",
            )}${ctx.field("Maximum span", "window", advanced.window || 160, "number", 'required min="20" max="400"')}<p>One group per line; alternatives separated by a vertical bar. All groups must match within one clause and the maximum span.</p></div><div data-safety-fields="exception">${ctx.select("Target combination", "target", targets, advanced.target || targets[0]?.[0])}${ctx.area("Exact exception clauses", "phrases", (advanced.phrases || []).join("\n"), 6000)}<p>One complete clause per line. Exceptions only suppress the selected combination in that clause, never keywords or account blacklists.</p></div>` +
            ctx.check("Enabled", "enabled", r.enabled),
        ),
      );
      ctx.syncSafetyFields(document.querySelector("#manage-form"));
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
    if (action === "manage-plan") {
      const p = ctx.plans.find((x) => x.id === oid) || {
        id: "",
        kind: "subscription",
        cycleUnit: "month",
        cycleCount: 1,
        amount: 999,
        originalAmount: 999,
        tokens: 100,
        currency: "USD",
        active: false,
        recommended: false,
        region: "GLOBAL",
      };
      ctx.modal(
        p.id ? "Edit plan" : "Create plan",
        ctx.form(
          "plan",
          p.id,
          p.version,
          `${ctx.field("Plan ID", "id", p.id, "text", p.id ? "readonly" : 'required pattern="[a-z0-9-]{1,40}"')}${ctx.field("Name", "name", p.name || "", "text", 'required maxlength="80"')}<div class="grid-two">${ctx.select(
            "Product type",
            "kind",
            [
              ["subscription", "Subscription"],
              ["tokens", "Token pack"],
            ],
            p.kind,
          )}${ctx.select(
            "Currency",
            "currency",
            ["USD", "CNY", "EUR", "VND", "KRW"].map((c) => [c, c]),
            p.currency,
          )}${ctx.field("Price in minor currency units", "amount", p.amount, "number", 'min="1" max="100000000" required')}${ctx.field("Reference price in minor units", "originalAmount", p.originalAmount, "number", 'min="1" max="100000000" required')}${ctx.select(
            "Billing period unit",
            "cycleUnit",
            [
              ["month", "month"],
              ["week", "week"],
            ],
            p.cycleUnit,
          )}${ctx.field("Billing period count", "cycleCount", p.cycleCount, "number", 'min="1" max="36" required')}${ctx.field("Tokens granted per purchase", "tokens", p.tokens, "number", 'min="0" max="100000" required')}${ctx.field("Region label", "region", p.region, "text", 'maxlength="40"')}</div>${ctx.check("On sale", "active", p.active)}${ctx.check("Recommended", "recommended", p.recommended)}${ctx.area("Benefit descriptions", "benefits", p.benefits || "")}<p class="notice">USD/CNY/EUR use cents; VND/KRW use whole currency units. Region is a display label, not a location restriction.</p>`,
        ),
      );
      return;
    }
    if (action === "manage-order") {
      const d = await ctx.api("/api/admin/orders/" + oid),
        o = d.order;
      ctx.modal(
        "Order details",
        `<p>${ctx.userText(o.id)}<br>${ctx.userText(o.email)}</p><p>${ctx.money(o.amount, o.currency)} · ${ctx.esc(o.status)}</p><h3>Frozen order benefits</h3><p>${ctx.userText(o.terms.name)} · ${o.terms.tokens} tokens · ${o.terms.kind === "tokens" ? "Token pack" : `${o.terms.cycleCount} ${o.terms.cycleUnit}`}</p>${ctx.form("order-note", oid, o.version, ctx.area("Operator note", "note", o.note))}<div class="toolbar">${o.status === "pending" ? ctx.button("cancel-order", oid, "Cancel order") + (d.manualSettlement && ctx.can("orders.finance") ? `<button class="btn secondary small" data-action="settle-order" data-id="${oid}">Confirm settlement</button>` : "") : ""}${o.status === "paid" ? ctx.button("refund", oid, "Record external refund") : ""}${ctx.button("dispute", oid, "Manage dispute")}</div>${o.refund ? `<p>Refund reference: ${ctx.userText(o.refund.reference)}</p>` : ""}<h3>Token history</h3>${ctx.table(["Date", "Change", "Reason"], o.ledger.map((l) => `<tr><td>${ctx.date(l.created)}</td><td>${l.delta}</td><td>${ctx.userText(l.reason)}</td></tr>`).join(""))}`,
      );
      return;
    }
    if (action === "manage-cancel-order") {
      ctx.modal(
        "Cancel order",
        ctx.form("cancel-order", oid, 1, "<p>Only an unpaid pending order can be cancelled.</p>"),
      );
      return;
    }
    if (action === "manage-refund") {
      ctx.modal(
        "Record external refund",
        ctx.form(
          "refund",
          oid,
          1,
          `<p class="notice">Complete the refund with your payment provider first. This records a full refund, reverses this order's tokens and recalculates membership. No money is transferred here.</p>${ctx.field("External refund reference", "reference", "", "text", 'required maxlength="200"')}${ctx.check("I verified the full refund was completed externally", "confirmExternal", false)}`,
        ),
      );
      return;
    }
    if (action === "manage-dispute") {
      ctx.modal(
        "Manage dispute",
        ctx.form(
          "dispute",
          oid,
          1,
          `${ctx.select(
            "Dispute status",
            "dispute",
            [
              ["open", "open"],
              ["closed", "closed"],
            ],
            "open",
          )}${ctx.field("External dispute reference", "reference", "", "text", 'required maxlength="200"')}<p class="notice">Opening a dispute suspends a non-admin customer and revokes sessions. Closing it does not automatically reactivate the account or refund payment.</p>`,
        ),
      );
      return;
    }
  }
  return { click };
};
