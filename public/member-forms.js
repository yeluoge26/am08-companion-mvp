window["member-forms"] = function (ctx) {
  function wire() {
    window.CharacterCommentsUI?.wire({ api: ctx.api, render: ctx.render, toast: ctx.toast });
    window.GuestChatUI?.wire(ctx.render);
    window.CreativeUI?.wire({ api: ctx.api, render: ctx.render, toast: ctx.toast });
    window.ChatMediaUI?.wire({ api: ctx.api, user: ctx.me });
    ctx.$("#draft-orientation")?.addEventListener("change", (e) => (ctx.draft.orientation = e.target.value));
    ctx.$("#feedback-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget,
        b = f.querySelector("button");
      b.disabled = true;
      f.dataset.key ||= ctx.key();
      try {
        const body = Object.fromEntries(new FormData(f));
        if (!body.messageId) delete body.messageId;
        await ctx.api("/api/feedback", {
          method: "POST",
          headers: { "Idempotency-Key": f.dataset.key },
          body,
        });
        await ctx.render();
        ctx.toast("反馈已提交 / Feedback submitted");
      } catch (err) {
        ctx.$(".form-error", f).textContent = err.message;
      } finally {
        b.disabled = false;
      }
    });

    ctx.wireMemory();
    ctx.$("#spending-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      try {
        const raw = f.elements.monthly_token_limit.value;
        await ctx.api("/api/me/settings", {
          method: "PATCH",
          body: { monthly_token_limit: raw === "" ? null : Number(raw), version: Number(f.dataset.version) },
        });
        await ctx.render();
        ctx.toast("Spending limit saved");
      } catch (err) {
        ctx.$(".form-error", f).textContent = err.message;
      }
    });

    ctx.$("#character-details")?.addEventListener("submit", (e) => {
      e.preventDefault();
      ctx.$("[data-action=wizard-next]")?.click();
    });
    if (ctx.route()[0] === "login") {
      const note = ctx.$(".auth>.muted");
      if (note) note.innerHTML = '<a class="pink" href="#forgot">Forgot your password?</a>';
    }
    ctx.$("#recovery-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = ctx.$("button", form);
      button.disabled = true;
      try {
        const payload = Object.fromEntries(new FormData(form));
        if (form.dataset.token) payload.token = form.dataset.token;
        const result = await ctx.api(form.dataset.token ? "/api/auth/reset" : "/api/auth/forgot", {
          method: "POST",
          body: payload,
        });
        if (form.dataset.token) {
          ctx.me = null;
          ctx.csrf = null;
          ctx.go("login");
          ctx.toast("Password reset. Please sign in with your new password.");
        } else {
          ctx.toast(result.notice);
          form.reset();
        }
      } catch (err) {
        ctx.$(".form-error", form).textContent = err.message;
      } finally {
        button.disabled = false;
      }
    });
    ctx.$$(".card").forEach((c) => {
      const v = ctx.$("video", c);
      if (v) {
        c.addEventListener("mouseenter", () => v.play().catch(() => {}));
        c.addEventListener("mouseleave", () => v.pause());
      }
    });
    for (const [selector, set] of [
      ["#orientation-filter", (v) => (ctx.orientationFilter = v)],
      ["#visual-filter", (v) => (ctx.visualFilter = v)],
    ])
      ctx.$(selector)?.addEventListener("change", (e) => {
        set(e.target.value);
        ctx.render();
      });
    ctx.watchSquare();
    ctx
      .$(".filters-toggle")
      ?.addEventListener("click", (e) =>
        e.currentTarget.setAttribute(
          "aria-expanded",
          String(ctx.$("#extra-filters").classList.toggle("expanded")),
        ),
      );
    ctx.$("#character-search")?.addEventListener("input", (e) => {
      const input = e.target;
      ctx.search = input.value;
      clearTimeout(ctx.searchTimer);
      ctx.searchTimer = setTimeout(async () => {
        if (!input.isConnected) return;
        const key = ctx.squareKey(ctx.category);
        try {
          const result = ctx.STATIC ? null : await ctx.fetchSquare(key);
          if (!input.isConnected || key !== ctx.squareKey(ctx.category)) return;
          ctx.squareData = result;
          ctx.$("#square-results").innerHTML = ctx.results();
          ctx.watchSquare();
        } catch (err) {
          ctx.toast(err.message);
        }
      }, 200);
    });
    ctx.$("#header-search")?.addEventListener("submit", (e) => {
      e.preventDefault();
      ctx.search = new FormData(e.currentTarget).get("query");
      ctx.go(
        (["home", "discover", "explore"].includes(ctx.route()[0]) ? ctx.route()[0] : "home") +
          "/" +
          ctx.category,
      );
    });
    ctx.$("#auth-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        button = ctx.$("button[type=submit]", form);
      button.disabled = true;
      try {
        const b = Object.fromEntries(new FormData(form));
        b.adult = !!b.adult;
        const register = form.dataset.register === "true";
        await ctx.api("/api/auth/" + (register ? "register" : "login"), { method: "POST", body: b });
        await ctx.refresh();
        const [,target,role] = ctx.route();
        ctx.go(target==="redeem"?"redeem":target==="beta" && ctx.featureState.betaMode ? "beta" :
          target==="profile" && role ? "profile/"+encodeURIComponent(role) : "home");
        ctx.toast(ctx.STATIC ? "Offline demo entered" : "Signed in successfully");
      } catch (err) {
        ctx.$(".form-error", form).textContent = err.message;
      } finally {
        button.disabled = false;
      }
    });
    ctx.$("#message-form")?.addEventListener("submit", ctx.sendChat);
    ctx.$("#profile-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      try {
        const name = new FormData(form).get("name");
        if (ctx.STATIC) {
          ctx.offline.user.name = name;
          ctx.persist();
        } else await ctx.api("/api/me", { method: "PATCH", body: { name } });
        await ctx.refresh();
        ctx.toast("Profile updated");
      } catch (err) {
        ctx.$(".form-error", form).textContent = err.message;
      }
    });
    ctx.$("#password-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      try {
        await ctx.api("/api/auth/password", { method: "POST", body: Object.fromEntries(new FormData(form)) });
        form.reset();
        ctx.toast("Password changed; other sessions have been signed out");
      } catch (err) {
        ctx.$(".form-error", form).textContent = err.message;
      }
    });
  }
  return { wire };
};
