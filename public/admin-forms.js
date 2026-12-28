window["admin-forms"] = function (ctx) {
  function syncSafetyFields(f) {
    const kind = f.elements.kind.value;
    for (const panel of f.querySelectorAll("[data-safety-fields]")) {
      const show =
        panel.dataset.safetyFields === (["combination", "exception"].includes(kind) ? kind : "basic");
      panel.hidden = !show;
      for (const el of panel.querySelectorAll("input,select,textarea")) el.disabled = !show;
    }
    f.elements.groups.required = kind === "combination";
    f.elements.phrases.required = kind === "exception";
    if (["user", "email"].includes(kind)) {
      f.elements.mode.value = "exact";
      f.elements.mode.disabled = true;
    }
  }
  document.addEventListener("change", (e) => {
    const f = e.target.closest("#manage-form");
    if (f?.dataset.kind === "safety-rule" && e.target.name === "kind") syncSafetyFields(f);
  });
  document.addEventListener("change", async (e) => {
    if (e.target.id !== "safety-import-file") return;
    const f = document.querySelector("#safety-import-form");
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 1048576) throw Error("Import file exceeds 1 MB");
      f.elements.payload.value = await file.text();
      ctx.importPrepared = null;
      document.querySelector("#safety-import-result").innerHTML = "";
    } catch (err) {
      f.querySelector(".form-error").textContent = err.message;
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.getAttribute("id") === "safety-test-form") {
      e.preventDefault();
      const f = e.target,
        b = f.querySelector("[type=submit]");
      b.disabled = true;
      try {
        const samples = f.elements.samples.value
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean),
          d = await ctx.api("/api/admin/safety/test", {
            method: "POST",
            body: {
              samples,
              direction: f.elements.direction.value,
              userId: f.elements.userId.value,
              email: f.elements.email.value,
            },
          });
        document.querySelector("#safety-test-result").innerHTML =
          `<p><span>Tested</span>: ${d.total} · <span>Blocked</span>: ${d.blocked}</p>${ctx.table(["Test messages", "Result", "Matched rules", "Applied exceptions"], d.results.map((r) => `<tr><td>${ctx.userText(samples[r.index])}</td><td>${r.blocked ? "Blocked" : "Allowed"}</td><td>${r.matched.map((x) => ctx.userText(x.label)).join("<br>")}</td><td>${(r.exempted || []).map((x) => ctx.userText(x.exceptionLabel) + " → " + ctx.userText(x.ruleLabel)).join("<br>")}</td></tr>`).join(""))}`;
        f.querySelector(".form-error").textContent = "";
      } catch (err) {
        f.querySelector(".form-error").textContent = err.message;
      } finally {
        b.disabled = false;
      }
      return;
    }
    if (e.target.getAttribute("id") === "safety-import-form") {
      e.preventDefault();
      const f = e.target,
        b = f.querySelector("[type=submit]");
      b.disabled = true;
      ctx.importPrepared = null;
      document.querySelector("#safety-import-result").innerHTML = "";
      try {
        const source = f.elements.payload.value,
          data = JSON.parse(source),
          d = await ctx.api("/api/admin/safety/import", { method: "POST", body: { ...data, preview: true } });
        if (!d.conflicts.length) ctx.importPrepared = { source, data, fingerprint: d.fingerprint };
        document.querySelector("#safety-import-result").innerHTML =
          `<p><span>New rules</span>: ${d.created} · <span>Skipped duplicates</span>: ${d.skipped} · <span>Conflicting rows</span>: ${ctx.esc(d.conflicts.join(", ") || "0")}</p>${!d.conflicts.length ? ctx.button("safety-apply", "", "Apply import") : ""}`;
        f.querySelector(".form-error").textContent = "";
      } catch (err) {
        f.querySelector(".form-error").textContent = err.message;
      } finally {
        b.disabled = false;
      }
      return;
    }
    if (e.target.getAttribute("id") === "safety-filter") {
      e.preventDefault();
      ctx.filters[ctx.current] = { ...Object.fromEntries(new FormData(e.target)), page: 1 };
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") === "moderation-filter") {
      e.preventDefault();
      ctx.filters[ctx.current] = { ...Object.fromEntries(new FormData(e.target)), page: 1 };
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") === "staff-filter") {
      e.preventDefault();
      ctx.staffQuery = new FormData(e.target).get("q");
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") === "metrics-filter") {
      e.preventDefault();
      const f = e.target,
        values = Object.fromEntries(new FormData(f));
      const days = (Date.parse(values.to) - Date.parse(values.from)) / 86400000;
      if (!Number.isFinite(days) || days < 0 || days > 92) {
        document.querySelector("#metrics-error").textContent = "Choose a valid date range of at most 93 days";
        return;
      }
      ctx.metricsFilter = values;
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") === "invite-filter") {
      e.preventDefault();
      ctx.filters.invites = { batch: new FormData(e.target).get("batch"), page: 1 };
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") === "manage-filter") {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      ctx.filters[ctx.current] = { ...d, page: 1 };
      await ctx.render();
      return;
    }
    if (e.target.getAttribute("id") !== "manage-form") return;
    e.preventDefault();
    const f = e.target,
      b = f.querySelector("[type=submit]");
    b.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(f)),
        oid = f.dataset.id,
        kind = f.dataset.kind;
      body.version = Number(f.dataset.version);
      let url,
        method = "POST";
      if (kind === "invite") {
        url = "/api/admin/invite-codes";
        for (const k of ["count", "days", "tokens", "max_uses"]) body[k] = Number(body[k]);
        body.expires = new Date(body.expires).toISOString();
      }
      if (kind === "invite-toggle") {
        url = "/api/admin/invite-codes/" + oid;
        method = "PATCH";
        body.enabled = f.elements.enabled.checked;
      }
      if (kind === "safety-config") {
        url = "/api/admin/safety/config";
        method = "PUT";
        body.keywords = f.elements.keywords.checked;
        body.blacklist = f.elements.blacklist.checked;
      }
      if (kind === "safety-rule") {
        url = "/api/admin/safety/rules" + (oid ? "/" + oid : "");
        method = oid ? "PUT" : "POST";
        body.enabled = f.elements.enabled.checked;
        if (body.kind === "combination") {
          body.mode = "all";
          body.value = JSON.stringify({
            key: f.elements.ruleKey.value,
            groups: f.elements.groups.value
              .split(/\r?\n/)
              .filter((x) => x.trim())
              .map((x) => x.split("|").map((t) => t.trim())),
            match: f.elements.termMatch.value,
            window: Number(f.elements.window.value),
          });
        } else if (body.kind === "exception") {
          body.mode = "exact";
          body.value = JSON.stringify({
            target: f.elements.target.value,
            phrases: f.elements.phrases.value
              .split(/\r?\n/)
              .map((x) => x.trim())
              .filter(Boolean),
          });
        } else body.mode = f.elements.mode.value;
      }
      if (kind === "staff") {
        url = "/api/admin/staff" + (oid ? "/" + oid : "");
        method = oid ? "PATCH" : "POST";
      }
      if (kind === "staff-password") url = "/api/admin/staff/" + oid + "/password";
      if (kind === "staff-sessions") url = "/api/admin/staff/" + oid + "/sessions";
      if (kind === "growth") {
        url = "/api/admin/relationship-rules";
        method = "PUT";
        body.enabled = f.elements.enabled.checked;
        body.xpPerReply = Number(body.xpPerReply);
        body.dailyCap = Number(body.dailyCap);
        body.levels = [1, 2, 3, 4, 5].map((level) => ({
          level,
          xp: Number(body["xp" + level]),
          name: body["name" + level],
          badge: body["badge" + level],
          promptHint: body["promptHint" + level],
        }));
      }
      if (kind === "rule") {
        url = "/api/admin/pricing-rules";
        method = "PUT";
        body.action = oid;
        body.cost = Number(body.cost);
        body.active = f.elements.active.checked;
      }
      if (kind === "appeal") url = "/api/admin/appeals/" + oid + "/resolve";
      if (kind === "report") url = "/api/admin/reports/" + oid + "/resolve";
      if (kind === "user") {
        url = "/api/admin/users/" + oid;
        method = "PATCH";
      }
      if (kind === "sessions") url = "/api/admin/users/" + oid + "/sessions";
      if (kind === "character") {
        url = "/api/admin/characters" + (oid ? "/" + oid : "");
        method = oid ? "PUT" : "POST";
        body.age = Number(body.age);
        body.rank = Number(body.rank);
        body.persona_fields = Object.fromEntries(
          [
            "background",
            "personality",
            "speech",
            "boundaries",
            "level1",
            "level2",
            "level3",
            "level4",
            "level5",
          ].map((k) => [k, body["persona_" + k]]),
        );
      }
      if (kind === "plan") {
        url = "/api/admin/plans" + (oid ? "/" + oid : "");
        method = oid ? "PUT" : "POST";
        for (const k of ["amount", "originalAmount", "tokens", "cycleCount"]) body[k] = Number(body[k]);
        for (const k of ["active", "recommended"]) body[k] = f.elements[k].checked;
      }
      if (kind === "order-note") {
        url = "/api/admin/orders/" + oid;
        method = "PATCH";
      }
      if (kind === "cancel-order") url = "/api/admin/orders/" + oid + "/cancel";
      if (kind === "refund") {
        url = "/api/admin/orders/" + oid + "/refund";
        body.confirmExternal = f.elements.confirmExternal.checked;
      }
      if (kind === "dispute") url = "/api/admin/orders/" + oid + "/dispute";
      await ctx.api(url, { method, body });
      document.querySelector("#modal").close();
      await ctx.refresh();
      await ctx.render();
      ctx.toast("Management change saved");
    } catch (err) {
      f.querySelector(".form-error").textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });
  return { syncSafetyFields };
};
