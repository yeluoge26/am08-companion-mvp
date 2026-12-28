window["member-square"] = function (ctx) {
  function card(c, index, defer = false) {
    return `<a href="#profile/${encodeURIComponent(c.id)}" class="card" data-character="${ctx.esc(c.id)}"><img ${defer === true && index >= 4 && window.IntersectionObserver ? "data-portrait" : "src"}="${ctx.image(c.small && matchMedia("(max-width: 700px)").matches ? c.small : c.thumb || c.image)}" alt="${ctx.esc(c.name)}" loading="${index < 4 ? "eager" : "lazy"}" fetchpriority="${index < 2 ? "high" : "auto"}" decoding="async">${c.video ? `<video src="${ctx.image(c.video)}" poster="${ctx.image(c.image)}" muted loop playsinline preload="none"></video>` : ""}<span class="card-badge">${c.owner_id ? "MY AI" : c.style === "Anime" ? "ANIME" : "FEATURED"}</span><button class="card-save" data-action="favorite" data-id="${ctx.esc(c.id)}" aria-label="${ctx.favorites.has(c.id) ? "Remove from" : "Add to"} collection">${ctx.favorites.has(c.id) ? "♥" : "♡"}</button><div class="card-info"><h3><span translate="no">${ctx.esc(c.name)}</span> <small>${ctx.esc(c.age)}</small></h3><small>${ctx.esc(c.style)}</small></div></a>`;
  }
  function grid(list, defer = false) {
    return list.length
      ? `<div class="cards" id="character-grid">${list.map((c, i) => card(c, i, defer)).join("")}</div>`
      : empty(
          "No characters yet",
          "Create a character or browse the collection.",
          "create",
          "Create Character",
        );
  }
  function empty(title, body, target = "", label = "") {
    return `<div class="empty">${ctx.icon("myai")}<h2>${ctx.esc(title)}</h2><p>${ctx.esc(body)}</p>${target ? `<a href="#${target}" class="btn">${ctx.esc(label)}</a>` : ""}</div>`;
  }
  function filtered() {
    return ctx.characters
      .filter(
        (c) =>
          !c.owner_id &&
          (ctx.category === "all"
            ? true
            : ctx.category === "anime"
              ? c.style === "Anime"
              : ctx.category === "guys"
                ? c.gender === "male"
                : ctx.category === "other"
                  ? !["male", "female"].includes(c.gender)
                  : c.gender === "female"),
      )
      .filter(
        (c) =>
          ctx.orientationFilter === "all" ||
          (c.settings?.orientation || "unspecified") === ctx.orientationFilter,
      )
      .filter((c) => ctx.visualFilter === "all" || c.style === ctx.visualFilter)
      .filter((c) =>
        (c.name + " " + (c.originalName || "") + " " + (c.tags || ""))
          .toLowerCase()
          .includes(ctx.search.toLowerCase()),
      );
  }
  function toolbar(base = "explore") {
    return `<section class="character-filters" aria-label="角色筛选"><div class="filter-search"><input type="search" id="character-search" aria-label="Search characters" placeholder="搜索角色与标签" value="${ctx.esc(ctx.search)}"><button class="chip" data-action="sort">Sort by name</button><button class="chip filters-toggle" type="button" aria-expanded="false" aria-controls="extra-filters">角色筛选</button></div><div id="extra-filters"><div class="filter-line"><strong>性别</strong>${[
      ["all", "全部"],
      ["girls", "女角色"],
      ["guys", "男角色"],
      ["other", "其他 / 未说明"],
    ]
      .map(([c, t]) => `<a class="chip ${ctx.category === c ? "active" : ""}" href="#${base}/${c}">${t}</a>`)
      .join(
        "",
      )}</div><div class="filter-line"><strong>性取向</strong><select id="orientation-filter" aria-label="性取向"><option value="all">全部性取向</option>${ctx.orientationOptions(ctx.orientationFilter)}</select><span class="muted tiny">仅展示明确填写的信息</span></div><div class="filter-line"><strong>画风</strong><select id="visual-filter" aria-label="画风"><option value="all">全部画风</option>${["Anime", "Realistic", "Illustration", "Other"].map((v) => `<option value="${v}" ${v === ctx.visualFilter ? "selected" : ""}>${v}</option>`).join("")}</select></div></div></section>`;
  }
  function results() {
    if (ctx.STATIC) return grid(filtered());
    const { characters: items, page, pages, total } = ctx.squareData;
    const next = { "zh-CN": "下一页", en: "Next", vi: "Trang sau", ja: "次へ", ko: "다음 페이지" }[
      window.CandyI18n.locale
    ];
    const controls =
      '<div class="square-pagination"><button type="button" class="chip" data-step="-1" ' +
      (page <= 1 ? "disabled" : "") +
      '>Previous</button><span aria-live="polite">' +
      page +
      " / " +
      pages +
      " · " +
      total +
      '</span><button type="button" class="chip" data-step="1" ' +
      (page >= pages ? "disabled" : "") +
      '><span translate="no">' +
      next +
      "</span></button></div>";
    return items.length ? grid(items, true) + controls : '<p class="muted">No matching characters.</p>';
  }
  let portraits;
  function watchSquare() {
    portraits?.disconnect();

    ctx.squareObserver?.disconnect();
    const root = ctx.$("#square-results"),
      ctrl = ctx.$(".square-pagination");
    if (!root || ctx.STATIC || !ctrl) return;
    if (window.IntersectionObserver) {
      portraits = new IntersectionObserver(
        (entries, observer) => {
          for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            observer.unobserve(target);
            target.src = target.dataset.portrait;
            delete target.dataset.portrait;
          }
        },
        { rootMargin: "150px" },
      );
      for (const img of ctx.$$("img[data-portrait]", root)) portraits.observe(img);
    }
    const state = ctx.squareData;
    let busy = false;
    async function move(step, append = false) {
      const next = state.page + step;
      if (busy || next < 1 || next > state.pages) return;
      busy = true;
      ctx.squareObserver?.disconnect();
      ctrl.setAttribute("aria-busy", "true");
      try {
        const data = await ctx.fetchSquare(state.key, next);
        if (!root.isConnected || state !== ctx.squareData || state.key !== ctx.squareKey(ctx.category))
          return;
        ctx.squareData = data;
        if (append) {
          const ids = new Set(ctx.$$(".card", root).map((el) => el.dataset.character));
          ctx.$("#character-grid", root).insertAdjacentHTML(
            "beforeend",
            data.characters
              .filter((c) => !ids.has(c.id))
              .map((c, i) => card(c, i, true))
              .join(""),
          );
          ctrl.querySelector("span").textContent = data.page + " / " + data.pages + " · " + data.total;
          ctrl.querySelector('[data-step="-1"]').disabled = false;
          ctrl.querySelector('[data-step="1"]').disabled = data.page >= data.pages;
        } else {
          root.innerHTML = results();
          root.scrollIntoView({ block: "start" });
        }
        watchSquare();
      } catch (e) {
        ctx.toast(e.message);
      } finally {
        busy = false;
        ctrl.removeAttribute("aria-busy");
      }
    }
    ctrl.onclick = (e) => {
      const button = e.target.closest("[data-step]");
      if (button) move(Number(button.dataset.step));
    };
    if (state.page < state.pages && window.IntersectionObserver) {
      ctx.squareObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting) && ctrl.isConnected && state === ctx.squareData)
            move(1, true);
        },
        { rootMargin: "320px 0px" },
      );
      ctx.squareObserver.observe(ctrl);
    }
  }
  function square(base = "home") {
    return `<section class="square-heading"><div><p class="square-eyebrow">AM08 · Character Square</p><h1>角色广场</h1><p class="subtitle">寻找合拍的角色，先读聊天片段，再开始你的故事。</p></div><a class="btn secondary" href="#create">Create Character</a></section><nav class="studio-tabs square-tabs" aria-label="广场导航"><a class="chip active" href="#home">角色</a><a class="chip" href="#samples">片段广场</a><a class="chip" href="#generate">生图工作台</a><a class="chip" href="#chat">我的对话</a></nav>${!ctx.me ? '<p class="notice">无需登录即可试聊，免费体验 5 次回复。</p>' : ""}${toolbar(base)}<div id="square-results">${results()}</div>`;
  }
  return { card, grid, empty, filtered, toolbar, results, watchSquare, square };
};
