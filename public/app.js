(() => {
  "use strict";
  const D = window.CANDY_DATA || { characters: [], slides: [], videos: [] },
    STATIC = document.querySelector("meta[name=app-mode]")?.content === "static";
  const $ = (s, r = document) => r.querySelector(s),
    $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const image = (p) => esc(p || D.characters[0]?.image || "");
  const key = () =>
    globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const date = (s) =>
    `<span translate="no" data-locale-date="${esc(s)}">${new Date(s).toLocaleDateString(window.CandyI18n.locale)}</span>`;
  const money = (v, c = "USD") =>
    `<span translate="no" data-locale-money="${v}" data-currency="${esc(c)}">${new Intl.NumberFormat(window.CandyI18n.locale, { style: "currency", currency: c }).format(v / 10 ** new Intl.NumberFormat("en", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits)}</span>`;
  let plans = [
    { id: "annual", name: "12 Months", months: 12, amount: 4788, currency: "USD", tokens: 1200 },
    { id: "quarterly", name: "3 Months", months: 3, amount: 2697, currency: "USD", tokens: 300 },
    { id: "monthly", name: "1 Month", months: 1, amount: 999, currency: "USD", tokens: 100 },
  ];
  const paths = {
    home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
    discover: "M3 5h18v14H3z M10 9l5 3-5 3z",
    shorts: "M7 2v20M17 2v20M3 6h18M3 18h18M10 9l5 3-5 3z",
    chat: "M21 11a9 9 0 0 1-9 9H4l-2 2V11a9 9 0 0 1 19 0Z M7 11h.01M12 11h.01M17 11h.01",
    collection: "M3 4h18v16H3z M3 15l5-5 4 4 3-3 6 5",
    create: "m4 20 13-13 3 3L7 23z M5 2v5M2 4h6M16 1v4M14 3h5",
    myai: "M12 21S2 15 2 8c0-5 7-6 10-1 3-5 10-4 10 1 0 7-10 13-10 13Z",
    premium: "m3 8 4-5h10l4 5-9 14Z M3 8h18M7 3l5 19 5-19",
    wallet: "M3 5h16v15H3z M14 10h8v6h-8z",
    settings:
      "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
    library: "M4 3h16v18H4z M7 7h10M7 11h10M7 15h5",
    admin: "M12 2 3 6v6c0 6 9 10 9 10s9-4 9-10V6Z",
  };
  function icon(n) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n] || paths.home}"/></svg>`;
  }
  let featureState = {
    betaMode: false,
    features: {
      shorts: false,
      collection: false,
      premium: true,
      wallet: true,
      createCharacter: true,
      voice: false,
      image: false,
    },
  };
  const featureRoutes = {
    shorts: "shorts",
    library: "shorts",
    collection: "collection",
    premium: "premium",
    tokens: "wallet",
    wallet: "wallet",
    create: "createCharacter",
    voice: "voice",
  };
  const routeEnabled = (page) => !featureRoutes[page] || featureState.features[featureRoutes[page]];
  let modelEnabled = false,
    activeChatController = null,
    billingMode = STATIC ? "offline" : "unavailable";
  let me = null,
    csrf = null,
    characters = D.characters,
    favorites = new Set(),
    renderId = 0,
    search = "",
    category = "all";
  let entryReady = false;
  let orientationFilter = "all",
    visualFilter = "all";
  let draft = {
    step: 0,
    style: "Realistic",
    gender: "female",
    orientation: "unspecified",
    name: "",
    age: 25,
    description: "",
    personality: "Friendly",
    voice: "Not connected",
    image: D.characters[0]?.image,
  };
  let offline = { user: null, characters: [], favorites: [], conversations: [], messages: [], orders: [] };
  try {
    offline = { ...offline, ...JSON.parse(localStorage.getItem("candy-offline-v2") || "{}") };
  } catch {}

  const visit = (() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("am08Journey") || "null");
      if (saved && Date.now() - saved.at < 86400000) return saved.id;
      const id = key();
      sessionStorage.setItem("am08Journey", JSON.stringify({id,at:Date.now()}));
      return id;
    } catch { return key(); }
  })();
  const seen = new Set();
  let tracking = Promise.resolve();
  window.trackShop = (stage, cid, plan) => {
    const tag = [stage,cid,plan].join("/");
    if (STATIC || seen.has(tag)) return;
    seen.add(tag);
    const task=tracking.then(()=>api("/api/commerce/event",{
      method:"POST",body:{visitor:visit,stage,cid,plan},signal:globalThis.AbortSignal?.timeout?.(4000)
    }));
    tracking=task.catch(()=>seen.delete(tag));
    return stage==="intent"?task:tracking;
  };
  async function api(url, options = {}) {
    if (url === "/api/auth/register" || (["/api/orders","/api/payments"].includes(url) && options.method==="POST")) options.body = {...options.body,visit};
    if (STATIC) return localApi(url, options);
    const headers = {
      "Content-Type": "application/json",
      "X-AM08-Locale": window.CandyI18n?.locale || "zh-CN",
      ...options.headers,
    };
    if (csrf) headers["X-CSRF-Token"] = csrf;
    const response =
      (!options.method && (await window.firstRead?.(url))) ||
      (await fetch(url, {
        ...options,
        headers,
        credentials: "same-origin",
        body: options.body ? JSON.stringify(options.body) : undefined,
      }));
    if (!(response.headers.get("content-type") || "").includes("application/json"))
      throw Object.assign(
        Error(
          response.status === 413 ? "录音请求超过服务限制，请缩短语音后重试" : "服务暂时不可用，请稍后重试",
        ),
        { status: response.status },
      );
    const data = await response.json();
    if (!response.ok) throw Object.assign(Error(data.error || "Request failed"), { status: response.status });
    if (data.csrf && !url.startsWith("/api/guest/")) csrf = data.csrf;
    return data;
  }
  window.addEventListener("am08-language", async () => {
    if (STATIC || !entryReady || window.SiteEntry?.blocked) return;
    const [page] = route();
    if (!["home", "guest", "chat", "profile", "discover", "myai", "generate"].includes(page)) return;
    const draftInput = document.querySelector("textarea");
    const draftValue = draftInput?.value;
    const currentRoute = location.href;
    try {
      await refresh();
      if (location.href !== currentRoute) return;
      await render();
      if (draftValue && location.href === currentRoute && document.querySelector("textarea"))
        document.querySelector("textarea").value = draftValue;
    } catch {
      /* Keep the current view on network errors. */
    }
  });
  let singleProfile = null,
    squareData = null,
    sortNames = false,
    squareObserver,
    searchTimer;
  const squareRoutes = ["home", "explore", "discover"];
  const squareCategory = (value) =>
    ["all", "girls", "anime", "guys", "other"].includes(value) ? value : "all";
  function squareKey(cat) {
    return new URLSearchParams({
      category: cat,
      orientation: orientationFilter,
      style: visualFilter,
      q: search,
      sort: sortNames ? "name" : "rank",
      limit: 18,
    }).toString();
  }
  async function fetchSquare(key, page = 1) {
    const result = await api("/api/square?" + key + "&page=" + page);
    return { ...result, key };
  }
  function initialSquare(key) {
    const template = $("#guest-square");
    template?.remove();
    const defaults = new URLSearchParams(key);
    if (
      !template ||
      template.dataset.language !== window.CandyI18n.locale ||
      ["category", "orientation", "style"].some((k) => defaults.get(k) !== "all") ||
      defaults.get("q") ||
      defaults.get("sort") !== "rank"
    )
      return fetchSquare(key);
    const data = JSON.parse(template.content.textContent);
    // Let visible portraits download alongside account and plan requests.
    if (!template.dataset.started)
      for (const card of data.characters.slice(0, 4)) {
        if (!card.thumb) continue;
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = card.small && matchMedia("(max-width: 700px)").matches ? card.small : card.thumb;
        link.fetchPriority = "high";
        document.head.append(link);
      }
    return { ...data, key };
  }
  async function refresh() {
    const [page, id] = route();
    const profileId = !STATIC && page === "profile" && id ? id : null;
    const squareRequest = !STATIC && squareRoutes.includes(page) ? squareKey(squareCategory(id)) : null;
    const conversation = !STATIC && ["guest", "chat","beta","tokens","premium","redeem"].includes(page);
    const catalog = conversation
      ? []
      : squareRequest
        ? initialSquare(squareRequest)
        : profileId
          ? api("/api/characters/" + encodeURIComponent(profileId)).then(
              ({ character }) => [character],
              (err) => {
                if (err.status === 404) return [];
                throw err;
              },
            )
          : api("/api/characters").then((r) => r.characters);
    const [features, result, productData, list] = await Promise.all([
      STATIC ? featureState : api("/api/features"),
      api("/api/me"),
      api("/api/plans"),
      catalog,
    ]);
    featureState = features;
    me = result.user;
    csrf = result.csrf;
    modelEnabled = !!result.modelEnabled;
    billingMode = productData.billingMode;
    plans = productData.plans;
    squareData = squareRequest ? list : null;
    characters = squareRequest ? [] : list;
    singleProfile = squareRequest || conversation ? "*" : profileId;
    favorites = new Set(me ? (await api("/api/favorites")).characters.map((c) => c.id) : []);
    return result;
  }
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => el.classList.remove("show"), 4000);
  }
  function modal(title, content) {
    const dialog = $("#modal");
    dialog.innerHTML = `<button class="close" data-action="close-modal" aria-label="Close">×</button><h2>${esc(title)}</h2>${content}`;
    dialog.showModal();
    wireMemory();
  }

  function route() {
    const aliases = {
      "/ai-anime": "explore/anime",
      "/ai-boyfriend": "explore/guys",
      "/ai-girlfriend": "explore/girls",
      "/home/discover": "discover",
      "/candy-shorts": "shorts",
      "/characters/new2": "create",
      "/characters/new4": "create",
      "/characters/new": "create",
      "/characters": "my-ai",
      "/collection": "collection",
      "/conversations/none": "chat",
      "/generate-image": "generate",
      "/subscriptions": "premium",
      "/users/sign_in": "login",
      "/users/sign_up": "register",
      "/legal-information": "legal",
      "/affiliate-program": "affiliate",
    };
    const c = characters.find((c) => c.route === location.pathname);
    const raw = location.hash.slice(1) || aliases[location.pathname] || (c ? "profile/" + c.id : "home");
    return raw.split("/").map(decodeURIComponent);
  }
  function go(s) {
    if (location.hash === "#" + s) render();
    else location.hash = s;
  }
  function needUser() {
    if (me) return true;
    go("login");
    return false;
  }

  const orientationLabels = (window.orientationLabels = {
    unspecified: "未说明",
    heterosexual: "异性恋",
    gay: "男同性恋",
    lesbian: "女同性恋",
    bisexual: "双性恋",
    pansexual: "泛性恋",
    asexual: "无性恋",
    other: "其他",
  });
  const orientationOptions = (value = "unspecified") =>
    Object.entries(orientationLabels)
      .map(([k, v]) => `<option value="${k}" ${value === k ? "selected" : ""}>${v}</option>`)
      .join("");

  let ageUI;

  let callUI, voiceUI;

  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "beta-redeem") return;
    e.preventDefault();
    if (!needUser()) return;
    const f = e.target,
      b = f.querySelector("button");
    b.disabled = true;
    try {
      await api("/api/beta/redeem", { method: "POST", body: { code: f.elements.code.value } });
      if ($("#modal").open) $("#modal").close();
      await refresh();
      await render();
      toast("Invitation redeemed");
    } catch (err) {
      $(".form-error", f).textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });

  const {
    spendingPanel,
    relationshipCard,
    updateRelationshipCard,
    anniversaryRow,
    relationshipDetails,
    memoryFacts,
    characterMemoryCard,
    updateMemoryCard,
    memoryCards,
    characterMemoryEditor,
    memoryPanel,
    wireMemory,
  } = window.createRelationshipUI({ $, $$, esc, date, api, toast });

  const ctx = {
    get offline() {
      return offline;
    },
    set offline(v) {
      offline = v;
    },
    get plans() {
      return plans;
    },
    set plans(v) {
      plans = v;
    },
    get D() {
      return D;
    },
    get key() {
      return key;
    },
    get characters() {
      return characters;
    },
    set characters(v) {
      characters = v;
    },
    get esc() {
      return esc;
    },
    get image() {
      return image;
    },
    get favorites() {
      return favorites;
    },
    set favorites(v) {
      favorites = v;
    },
    get icon() {
      return icon;
    },
    get category() {
      return category;
    },
    set category(v) {
      category = v;
    },
    get orientationFilter() {
      return orientationFilter;
    },
    set orientationFilter(v) {
      orientationFilter = v;
    },
    get visualFilter() {
      return visualFilter;
    },
    set visualFilter(v) {
      visualFilter = v;
    },
    get search() {
      return search;
    },
    set search(v) {
      search = v;
    },
    get orientationOptions() {
      return orientationOptions;
    },
    get STATIC() {
      return STATIC;
    },
    get squareData() {
      return squareData;
    },
    set squareData(v) {
      squareData = v;
    },
    get squareObserver() {
      return squareObserver;
    },
    set squareObserver(v) {
      squareObserver = v;
    },
    get $() {
      return $;
    },
    get $$() {
      return $$;
    },
    get fetchSquare() {
      return fetchSquare;
    },
    get squareKey() {
      return squareKey;
    },
    get toast() {
      return toast;
    },
    get me() {
      return me;
    },
    set me(v) {
      me = v;
    },
    get api() {
      return api;
    },
    get modelEnabled() {
      return modelEnabled;
    },
    set modelEnabled(v) {
      modelEnabled = v;
    },
    get routeEnabled() {
      return routeEnabled;
    },
    get featureState() {
      return featureState;
    },
    set featureState(v) {
      featureState = v;
    },
    get wire() {
      return wire;
    },
    get route() {
      return route;
    },
    get draft() {
      return draft;
    },
    set draft(v) {
      draft = v;
    },
    get orientationLabels() {
      return orientationLabels;
    },
    get billingMode() {
      return billingMode;
    },
    set billingMode(v) {
      billingMode = v;
    },
    get money() {
      return money;
    },
    get date() {
      return date;
    },
    get ageUI() {
      return ageUI;
    },
    set ageUI(v) {
      ageUI = v;
    },
    get refresh() {
      return refresh;
    },
    get render() {
      return render;
    },
    get spendingPanel() {
      return spendingPanel;
    },
    get memoryPanel() {
      return memoryPanel;
    },
    get characterMemoryCard() {
      return characterMemoryCard;
    },
    get relationshipCard() {
      return relationshipCard;
    },
    get callUI() {
      return callUI;
    },
    set callUI(v) {
      callUI = v;
    },
    get voiceUI() {
      return voiceUI;
    },
    set voiceUI(v) {
      voiceUI = v;
    },
    get modal() {
      return modal;
    },
    get go() {
      return go;
    },
    get updateRelationshipCard() {
      return updateRelationshipCard;
    },
    get updateMemoryCard() {
      return updateMemoryCard;
    },
    get activeChatController() {
      return activeChatController;
    },
    set activeChatController(v) {
      activeChatController = v;
    },
    get csrf() {
      return csrf;
    },
    set csrf(v) {
      csrf = v;
    },
    get entryReady() {
      return entryReady;
    },
    set entryReady(v) {
      entryReady = v;
    },
    get renderId() {
      return renderId;
    },
    set renderId(v) {
      renderId = v;
    },
    get shell() {
      return shell;
    },
    get squareRoutes() {
      return squareRoutes;
    },
    get squareCategory() {
      return squareCategory;
    },
    get singleProfile() {
      return singleProfile;
    },
    set singleProfile(v) {
      singleProfile = v;
    },
    get auth() {
      return auth;
    },
    get grid() {
      return grid;
    },
    get needUser() {
      return needUser;
    },
    get betaForm() {
      return betaForm;
    },
    get square() {
      return square;
    },
    get profile() {
      return profile;
    },
    get empty() {
      return empty;
    },
    get videoGrid() {
      return videoGrid;
    },
    get create() {
      return create;
    },
    get tokenStore() {
      return tokenStore;
    },
    get premium() {
      return premium;
    },
    get wallet() {
      return wallet;
    },
    get chat() {
      return chat;
    },
    get settings() {
      return settings;
    },
    get moderationPage() {
      return moderationPage;
    },
    get recovery() {
      return recovery;
    },
    get legal() {
      return legal;
    },
    get feedbackPage() {
      return feedbackPage;
    },
    get faq() {
      return faq;
    },
    get wireMemory() {
      return wireMemory;
    },
    get watchSquare() {
      return watchSquare;
    },
    get searchTimer() {
      return searchTimer;
    },
    set searchTimer(v) {
      searchTimer = v;
    },
    get results() {
      return results;
    },
    get sendChat() {
      return sendChat;
    },
    get persist() {
      return persist;
    },
    get relationshipDetails() {
      return relationshipDetails;
    },
    get anniversaryRow() {
      return anniversaryRow;
    },
    get characterMemoryEditor() {
      return characterMemoryEditor;
    },
    get memoryFacts() {
      return memoryFacts;
    },
    get sortNames() {
      return sortNames;
    },
    set sortNames(v) {
      sortNames = v;
    },
    get prepareCalls() {
      return prepareCalls;
    },
  };
  const { localApi, persist, requireOffline } = window["member-offline"](ctx);
  const { card, grid, empty, filtered, toolbar, results, watchSquare, square } = window["member-square"](ctx);
  const { feedbackPage, shell, footer, faq, videoGrid, profile, legal } = window["member-layout"](ctx);
  const { auth, create, tokenStore, premium, orderTable, wallet, recovery, moderationPage, settings } =
    window["member-account"](ctx);
  const { chat, failureNotice, message, prepareCalls, accessText, betaForm, showPaywall, sendChat } =
    window["member-chat"](ctx);
  const { render } = window["member-router"](ctx);
  const { wire } = window["member-forms"](ctx);
  const { bindActions } = window["member-actions"](ctx);
  bindActions();

  $("#modal").addEventListener("click", (e) => {
    if (e.target === $("#modal")) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        e.target.close();
    }
  });
  window.addEventListener("hashchange", () => {
    activeChatController?.abort();
    render();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.body.classList.remove("mobile-menu");
  });
  (async () => {
    try {
      await window.CandyI18n?.ready;
      await window.telegramBootstrap?.();
      if (STATIC && !window.CANDY_DATA)
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "/data.js";
          script.onload = resolve;
          script.onerror = () => reject(Error("Unable to load character catalog"));
          document.head.append(script);
        });
      if (STATIC) Object.assign(D, window.CANDY_DATA);
      if (!squareRoutes.includes(route()[0])) $("#guest-square")?.remove();
      await refresh();
      entryReady = true;
      await render(true);
    } catch (e) {
      $("#app").innerHTML =
        `<div class="error-page"><h1>Unable to connect</h1><p>${esc(e.message)}</p><p>Start the MVP server with <code>npm start</code>, or open the separate offline static version.</p></div>`;
    }
  })();
})();
