window.adminSafetyActions = async function (ctx, action, b, oid) {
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
    ["manage-safety-samples", "manage-safety-advanced-samples", "manage-safety-adversarial-samples"].includes(
      action,
    )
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
};
