window["member-router"] = function (ctx) {
  async function render(initial = false) {
    if (!ctx.entryReady) return;
    const rid = ++ctx.renderId;
    const [page, arg] = ctx.route();
    let previewData, guestData;
    const assets = Promise.all([
      window.routeAssets?.ensure(page, window.CandyI18n.locale),
      page === "profile" && ctx.route()[2] === "generate"
        ? window.routeAssets?.ensure("generate", window.CandyI18n.locale)
        : null,
    ]);
    assets.catch(() => {}); // A canceled age dialog can end this render early.
    window.routeAssets?.idle(page);
    if (arg && ["profile", "guest", "chat", "generate"].includes(page) && window.SiteEntry) {
      try {
        const accepted = await SiteEntry.ensure({
          staticMode: ctx.STATIC,
          force: !!window.telegramNeedsConsent,
        });
        if (rid !== ctx.renderId) return;
        if (!accepted) {
          location.replace("#home");
          return;
        }
        if (window.telegramNeedsConsent) {
          await window.telegramBootstrap(true);
          await ctx.refresh();
          if (rid !== ctx.renderId) return;
        }
      } catch (e) {
        ctx.shell("home", '<p role="alert">' + ctx.esc(e.message) + '</p><a href="#home">Go home</a>');
        return;
      }
    }
    if (!ctx.STATIC) {
      try {
        const key = ctx.squareRoutes.includes(page) ? ctx.squareKey(ctx.squareCategory(arg)) : null;
        const direct = page === "profile" && arg && ctx.singleProfile && arg !== ctx.singleProfile;
        const needList =
          !["guest", "chat","beta","tokens","premium","redeem"].includes(page) &&
          !key &&
          ctx.singleProfile &&
          !direct &&
          (page !== "profile" || arg !== ctx.singleProfile);
        const request = key
          ? initial === true && ctx.squareData?.key === key
            ? ctx.squareData
            : ctx.fetchSquare(key)
          : direct
            ? ctx.api("/api/characters/" + encodeURIComponent(arg))
            : needList
              ? ctx.api("/api/characters")
              : null;
        const detail = page === "profile" && arg && (direct || ctx.characters.some((c) => c.id === arg));
        if (detail && initial !== true && matchMedia("(max-width: 700px)").matches) {
          const thumb = ctx.squareData?.characters.find((c) => c.id === arg)?.thumb;
          if (thumb) {
            const link = document.createElement("link");
            link.rel = "preload";
            link.as = "image";
            link.href = thumb;
            link.fetchPriority = "high";
            document.head.append(link);
            setTimeout(() => link.remove(), 5000);
          }
        }
        const [features, catalog, preview, guest] = await Promise.all([
          initial === true ? ctx.featureState : ctx.api("/api/features"),
          request,
          detail ? ctx.api("/api/characters/" + encodeURIComponent(arg) + "/preview") : null,
          page === "guest" && !ctx.me && arg && initial !== true
            ? ctx.api("/api/guest/characters/" + encodeURIComponent(arg)).catch((err) => ({ error: err }))
            : null,
          assets,
        ]);
        guestData = guest;
        previewData = preview;
        if (rid !== ctx.renderId) return;
        ctx.featureState = features;
        if (key) ctx.squareData = catalog;
        else if (direct) {
          ctx.characters = [catalog.character];
          ctx.singleProfile = arg;
        } else if (catalog) {
          ctx.characters = catalog.characters;
          ctx.singleProfile = null;
        }
        if (["shorts", "library"].includes(page) && ctx.routeEnabled(page)) {
          const response = await fetch("/catalog.json", { cache: "no-store" });
          if (!response.ok) throw Error("Unable to load character catalog");
          ctx.D.videos = (await response.json()).videos || [];
          if (rid !== ctx.renderId) return;
        }
      } catch (e) {
        ctx.shell("home", `<p role="alert">${ctx.esc(e.message)}</p>`);
        return;
      }
    }
    if (!ctx.routeEnabled(page) || (page === "beta" && !ctx.featureState.betaMode)) {
      ctx.go("home");
      return;
    }
    let content = "";
    if (page === "admin") {
      location.replace("/admin/#admin/" + (arg || "overview"));
      return;
    }
    try {
      if (
        ["snippets", "collection", "my-ai", "wallet", "settings", "moderation", "admin"].includes(page) &&
        !ctx.me
      ) {
        ctx.shell("login", ctx.auth(false));
        return;
      }
      switch (page) {
        case "samples": {
          const examples = ctx.STATIC ? [] : (await ctx.api("/api/character-previews")).previews;
          const ids = new Set(examples.map((p) => p.characterId));
          content =
            '<h1>先读一段，再开始聊天</h1><p class="subtitle">官方编写的角色示例 · 不包含用户私密聊天</p>' +
            ctx.grid(ctx.characters.filter((c) => ids.has(c.id)));
          break;
        }
        case "guest":
          if (ctx.me) {
            ctx.go("profile/" + arg);
            return;
          }
          content = await GuestChatUI.page(arg, guestData);
          break;
        case "redeem":
          content=ctx.STATIC?"":await window.redeemPage();
          break;
        case "beta":
          content = await ctx.premium(arg === "tokens");
          break;
        case "home":
          ctx.category = ["all", "girls", "anime", "guys", "other"].includes(arg) ? arg : "all";
          content = ctx.square("home");
          break;
        case "explore":
          ctx.category = ["all", "girls", "anime", "guys", "other"].includes(arg) ? arg : "all";
          content = ctx.square("explore");
          break;
        case "profile": {
          const c = ctx.characters.find((c) => c.id === arg);
          content = c
            ? await ctx.profile(c, previewData)
            : ctx.empty("Character not found", "This profile is unavailable.", "home", "Go home");
          break;
        }
        case "discover":
          ctx.category = ["all", "girls", "anime", "guys", "other"].includes(arg) ? arg : "all";
          content = ctx.square("discover");
          break;
        case "shorts":
          content = `<h1>Candy <span class="pink">Shorts</span></h1><p class="subtitle">Public preview clips · stored locally</p>${ctx.videoGrid(ctx.D.videos)}`;
          break;
        case "collection":
          content = `<h1>Your collection</h1><p class="subtitle">All your saved companions, in one place</p>${ctx.favorites.size ? ctx.grid(ctx.characters.filter((c) => ctx.favorites.has(c.id))) : ctx.empty("Your collection is waiting", "Tap the heart on a character to save it here.", "explore/girls", "Explore characters")}`;
          break;
        case "create":
          content = ctx.create();
          break;
        case "my-ai": {
          const list = ctx.characters.filter((c) => c.owner_id === ctx.me.id);
          content = `<div class="section-heading"><h1>My AI</h1><a class="btn" href="#create">Create Character</a></div>${list.length ? ctx.grid(list) : ctx.empty("Create your first companion", "Choose a style and make it your own.", "create", "Create Character")}`;
          break;
        }
        case "tokens":
          content = await ctx.tokenStore();
          break;
        case "premium":
          content = await ctx.premium();
          break;
        case "wallet":
          content = await ctx.wallet();
          break;
        case "chat":
          content = ctx.me ? await ctx.chat(arg) : await GuestChatUI.list();
          break;
        case "settings":
          content = await ctx.settings();
          break;
        case "moderation":
          content = await ctx.moderationPage();
          break;
        case "forgot":
          content = ctx.recovery();
          break;
        case "reset":
          content = ctx.recovery(arg);
          break;
        case "login":
        case "register":
          content = ctx.auth(page === "register");
          break;
        case "legal":
          content = ctx.legal();
          break;
        case "feedback":
          if (!ctx.needUser()) return;
          content = await ctx.feedbackPage(arg, ctx.route()[2]);
          break;
        case "help":
          content = `<h1>Help center</h1>${ctx.faq()}<div class="panel section"><h2>Account support</h2><a class="btn" href="#feedback">意见反馈与客服 / Feedback &amp; support</a><p class="muted">Contact the operator of this installation for account recovery, data export or deletion requests. Original-site customer support is not connected to this installation.</p></div>`;
          break;
        case "affiliate":
          content = `<h1>AM08 <span class="pink">Affiliate</span></h1><div class="panel"><h2>Partner program</h2><p class="muted"><a href="/partner/">AM08 Partner Portal</a></p><a class="btn secondary" href="#home">Explore the platform</a></div>`;
          break;
        case "generate":
        case "snippets":
          content = ctx.STATIC
            ? '<div class="notice">此功能需要登录 MVP 服务器；静态预览不保存服务器任务。</div>'
            : await CreativeUI.page(page, arg, { api: ctx.api, characters: ctx.characters, user: ctx.me });
          break;
        case "library":
          content = `<h1>Local media library</h1><p class="subtitle">${ctx.D.videos.length} public preview videos · assets served locally</p><div class="toolbar"><a class="chip active" href="#library">Videos</a><a class="chip" href="#explore/girls">Character portraits</a></div>${ctx.videoGrid(ctx.D.videos)}`;
          break;
        default:
          content = ctx.empty("Page not found", "Choose a page from the sidebar.", "home", "Go home");
      }
      if (rid !== ctx.renderId) return;
      ctx.shell(page, content);
      window.showOffers(page,rid).catch(()=>{});
      window.trackShop("visit");
      if (page === "profile" && arg) window.trackShop("profile",arg);
      if (page === "guest" && document.querySelector("#guest-message-form")) {
        window.trackShop("chat",arg);
        if(document.querySelector("#guest-message-form textarea:disabled")) window.trackShop("wall",arg);
      }
      if(page==="chat" && arg && document.querySelector("#message-form")) window.trackShop("chat",document.querySelector("#message-form").dataset.character);
      if(["beta","premium","tokens"].includes(page)) window.trackShop("shop");
      if (initial === true) window.AM08Timing?.ready();
      if (page === "chat") {
        const box = ctx.$("#messages");
        if (box) box.scrollTop = box.scrollHeight;
      }
      window.scrollTo(0, 0);
    } catch (e) {
      if (rid === ctx.renderId)
        ctx.shell(
          page,
          `<div class="error-page"><h1>Unable to load this page</h1><p class="muted">${ctx.esc(e.message)}</p><button class="btn" data-action="retry">Try again</button></div>`,
        );
    }
  }
  return { render };
};
