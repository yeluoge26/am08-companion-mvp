window["member-layout"] = function (ctx) {
  async function feedbackPage(page = 1, messageId = "") {
    page = Math.max(1, Number(page) || 1);
    const d = await ctx.api("/api/feedback?page=" + page);
    return `<h1>意见反馈与客服 / Feedback & support</h1><form id="feedback-form" class="panel stack"><label>分类 / Category<select name="category">${[
      ["general", "一般反馈"],
      ["repetition", "回复重复"],
      ["memory", "记忆错误"],
      ["persona", "人设不符"],
      ["irrelevant", "答非所问"],
      ["account", "账号问题"],
      ["bug", "功能故障"],
    ]
      .map(([k, l]) => `<option value="${k}">${l} / ${k}</option>`)
      .join(
        "",
      )}</select></label><label>消息编号（可选） / Message ID<input name="messageId" maxlength="64" value="${ctx.esc(messageId)}"></label><label>问题描述 / Description<textarea name="content" maxlength="2000" required></textarea></label><p>请勿填写密码、验证码或支付信息。/ Do not include secrets.</p><p class="form-error" role="alert"></p><button class="btn">提交 / Submit</button></form><h2>我的反馈 / My feedback</h2>${d.items.map((x) => `<article class="panel section"><small>${ctx.esc(x.category)} · ${ctx.esc(x.status)}</small><p>${ctx.esc(x.content)}</p><p>${ctx.esc(x.reply || "等待处理 / Awaiting review")}</p></article>`).join("") || "<p>暂无反馈 / No feedback yet</p>"}<nav>${page > 1 ? `<a class="btn" href="#feedback/${page - 1}">上一页 / Previous</a>` : ""}${page * 50 < d.total ? `<a class="btn" href="#feedback/${page + 1}">下一页 / Next</a>` : ""}</nav>`;
  }
  function shell(page, content) {
    const nav = [
      ["home", "角色广场", "home"],
      ["chat", "我的对话", "chat"],
      ["collection", "Collection", "collection"],
      ["samples", "片段广场", "chat"],
      ["snippets", "我的私密片段", "collection"],
      ["generate", "生图工作台", "create"],
      ["create", "Create Character", "create"],
      ["my-ai", "My AI", "myai"],
    ];
    ctx.$("#app").innerHTML =
      `<header class="header"><button class="menu-button" data-action="menu" aria-label="Toggle navigation">☰</button><a class="brand" href="#home">AM08<span> Companion</span></a><nav class="header-tabs" aria-label="Categories">${[
        ["all", "All"],
        ["girls", "♀ Girls"],
        ["anime", "◎ Anime"],
        ["guys", "♂ Guys"],
        ["other", "Other"],
      ]
        .map(
          ([c, t]) =>
            `<a href="#home/${c}" class="${ctx.category === c && ["home", "discover", "explore"].includes(page) ? "active" : ""}">${t}</a>`,
        )
        .join(
          "",
        )}</nav><form class="header-search" id="header-search"><span>⌕</span><input aria-label="Search characters" placeholder="Search characters and tags…" name="query"></form><div class="header-right"><select id="language-select" class="language-select" aria-label="Language / 语言" translate="no"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="ko">한국어</option></select><a href="#${ctx.me ? "settings" : "login"}" class="avatar" aria-label="${ctx.me ? "Account settings" : "Sign in"}">${ctx.me ? ctx.esc(ctx.me.name.slice(0, 1).toUpperCase()) : "♙"}</a></div></header><button class="h5-menu-backdrop" data-action="menu" aria-label="Close navigation"></button><aside class="sidebar">${nav.map(([r, t, i]) => `<a class="navlink ${page === r || (r === "home" && ["discover", "explore"].includes(page)) ? "active" : ""} ${r === "premium" ? "premium" : ""}" href="#${r}">${ctx.icon(i)}<span class="navlabel">${t}</span></a>`).join("")}<div class="sidebar-bottom">${ctx.me && !ctx.STATIC ? `<a href="#moderation" class="navlink">${ctx.icon("settings")}<span class="navlabel">Reports and appeals</span></a>` : ""}<a href="#wallet" class="navlink">${ctx.icon("wallet")}<span class="navlabel">Tokens & orders</span></a><a href="#settings" class="navlink">${ctx.icon("settings")}<span class="navlabel">${ctx.me ? "Settings" : "Sign in"}</span></a>${ctx.me?.role === "admin" ? `<a href="/admin/" class="navlink">${ctx.icon("admin")}<span class="navlabel">Administration</span></a>` : ""}<div class="sidebar-note"><a href="#legal">Legal Terms</a> · <a href="#help">Help Center</a><br>${ctx.modelEnabled ? "AM08 companion · AI chat enabled" : "AM08 companion · AI not connected"}</div></div></aside><main class="main">${ctx.STATIC ? '<div class="offline-ribbon">Offline static preview · data stays in this browser · no real account or payment</div>' : ""}<div class="content">${content}${!["chat", "login", "register", "create"].includes(page) ? footer() : ""}</div></main><nav class="mobile-nav" aria-label="Mobile navigation">${[
        ["home", "角色广场", "home"],
        ["samples", "片段广场", "collection"],
        ["chat", "我的对话", "chat"],
        ["create", "Create", "create"],
        ["settings", "Settings", "settings"],
      ]
        .map(
          ([r, t, i]) =>
            `<a href="#${r}" class="${page === r.split("/")[0] || (r === "home" && ["discover", "explore"].includes(page)) ? "active" : ""}" ${page === r.split("/")[0] || (r === "home" && ["discover", "explore"].includes(page)) ? 'aria-current="page"' : ""}>${ctx.icon(i)}<span>${t}</span></a>`,
        )
        .join("")}</nav>`;
    for (const a of ctx.$$('#app a[href^="#"]'))
      if (!ctx.routeEnabled(a.hash.slice(1).split("/")[0])) a.remove();
    if (ctx.featureState.betaMode) {
      ctx
        .$(".sidebar-bottom")
        .insertAdjacentHTML("afterbegin", '<a class="navlink" href="#beta">View subscription plans</a><a class="navlink" href="#beta/tokens">Token store</a>');
    }
    if(!ctx.STATIC)ctx.$(".sidebar-bottom").insertAdjacentHTML("afterbegin",`<a class="navlink" href="#redeem" translate="no">${window.redeemLabel()}</a>`);
    document.body.classList.remove("mobile-menu");
    ctx.wire();
    window.CandyI18n.apply();
  }
  function footer() {
    return `<footer class="footer"><div><a class="brand" href="#home">AM08<span> Companion</span></a><span class="brand-note">${ctx.modelEnabled ? "Independent companion platform · AI chat enabled" : "Independent companion platform · model API disabled"}</span></div><div><a href="#legal">Terms & privacy</a><a href="#help">Help center</a></div></footer>`;
  }
  function faq() {
    return [
      [
        "What is included in this version?",
        "You can browse local characters and previews, create a profile, save favorites, and store conversations.",
      ],
      [
        "Are AI replies connected?",
        ctx.modelEnabled
          ? "AI text replies are enabled. Image, voice and video generation are not connected."
          : "Not yet. Your messages are saved, but this version does not generate replies, images, voice, or video.",
      ],
      [
        "Are the videos stored locally?",
        "Yes. The included public preview videos, images, icons and fonts are served from the local asset directory.",
      ],
      [
        "Will selecting a plan charge me?",
        "No payment is collected by this MVP itself. An order remains pending until an operator confirms settlement or a configured billing adapter sends a verified event.",
      ],
      [
        "Who operates this platform?",
        "AM08 is operated independently. Authorized character sources are identified on character profiles.",
      ],
    ]
      .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`)
      .join("");
  }
  function videoGrid(videos) {
    if (!videos.length) return '<p class="muted">No reviewed video previews are available.</p>';
    return `<div class="video-grid">${videos.map((v) => `<article class="video-tile"><video controls playsinline preload="none" poster="${ctx.image(v.poster)}" src="${ctx.image(v.src)}" aria-label="${ctx.esc(v.title)}"></video><div class="video-caption"><h3>${ctx.esc(v.title)}</h3><a href="${ctx.image(v.src)}" download>Save MP4</a></div></article>`).join("")}</div>`;
  }
  async function profile(c, preview) {
    return RoleDetailUI.page(c, {
      api: ctx.api,
      previewData: preview,
      user: ctx.me,
      tab: ctx.route()[2] || "about",
      commentPage: Number(ctx.route()[3] || 1),
      favorite: ctx.favorites.has(c.id),
      staticMode: ctx.STATIC,
    });
  }
  function legal() {
    const timing = {
      "zh-CN":
        "我们按国家或地区、网络节点和页面类型汇总首屏、接口和聊天首字耗时，最多保留 93 个 UTC 日。性能统计不包含聊天内容或账号标识。可开启浏览器 DNT 或 GPC 停止上报。",
      en: "We aggregate page, API and first reply timings by country, network edge and page type for up to 93 UTC days. Measurements exclude chat content and account identifiers. Enable DNT or GPC to opt out.",
      vi: "Thống kê tốc độ tải trang, API và phản hồi đầu tiên theo quốc gia, điểm mạng và loại trang trong tối đa 93 ngày UTC. Không ghi nội dung trò chuyện hay mã tài khoản. Bật DNT hoặc GPC để từ chối.",
      ja: "初期表示、API、最初の応答の時間を国・配信拠点・ページ別に最長93日間（UTC）集計します。チャット内容やアカウントIDは含みません。DNT または GPC で停止できます。",
      ko: "국가, 네트워크 거점, 페이지별로 첫 화면과 API 및 첫 응답 시간을 최대 93일간(UTC) 집계합니다. 대화 내용 및 계정 ID는 제외되며 DNT 또는 GPC를 켜면 수집하지 않습니다.",
    };
    return `<h1>Terms & privacy</h1><div class="panel stack"><h2>Independent companion platform</h2><p>This independent platform uses card.land character assets under authorization supplied by the operator. Third-party characters and media remain the property of their respective owners.</p><h2>Accounts and data</h2><p translate="no">${timing[window.CandyI18n.locale]}</p><p>On the MVP server, account details, password hashes, sessions, characters, messages, favorites, orders and audit records are stored in a local SQLite database. Passwords are salted and hashed; they are not stored in plain text. On the static preview, demo data is stored in your browser only.</p><h2>AI and billing</h2><p>${ctx.modelEnabled ? "AI chat uses OpenAI. Recent conversation messages and character metadata are sent to OpenAI to generate replies. API response storage is disabled. Local messages and replies remain in SQLite. Image, voice and video generation are not connected." : "Model APIs are disabled. Messages are stored without an AI response. Demonstration prices are configurable and no payment is collected by this app itself. An external payment provider and verified callback must be configured before taking payments."}</p><h2>Before public launch</h2><p>The deployment operator must supply their legal entity, contact details, applicable terms, privacy notices, retention policy and payment terms. This page documents the current build; it is not a substitute for those operator-specific documents.</p><h2>Help</h2><p>Account recovery and data deletion requests should be directed to the deployment operator. No external support team is connected.</p></div>`;
  }
  return { feedbackPage, shell, footer, faq, videoGrid, profile, legal };
};
