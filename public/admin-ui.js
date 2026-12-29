window.createAdminUI = ({
  api,
  esc,
  money,
  date,
  modal,
  toast,
  render,
  refresh,
  operationsPanel,
  can = () => true,
}) => {
  const commentsUI = window.createCommentModerationUI?.({ api, esc, render, toast, can });
  const previewsUI = window.createCharacterPreviewsUI?.({ api, esc, render, toast, can });
  const assetLibraryUI = window.createAssetLibraryUI?.({ api, esc });
  const callPoolUI = window.createCallPoolUI?.({ api, esc, render, toast, can });
  const importsUI = window.createCharacterImportsUI?.({ api, esc, render, toast, can });
  const ageUI = window.createAgeAccessUI?.({
    api,
    esc,
    refresh: async () => {
      await refresh();
      await render();
    },
    toast,
  });
  const filters = {
    invites: { batch: "", page: 1 },
    users: { q: "", status: "", page: 1 },
    characters: { q: "", status: "", page: 1 },
    orders: { q: "", status: "", page: 1 },
    reports: { status: "open", type: "", page: 1 },
    appeals: { status: "pending", page: 1 },
    safety: { q: "", kind: "", page: 1 },
    hits: { user: "", page: 1 },
  };
  let metricsFilter = {},
    staffQuery = "",
    feedbackPage = 1,
    feedbackStatus = "";
  let inviteCodes = [],
    current = "overview",
    characters = [],
    plans = [],
    images = [],
    rules = [],
    growth = null,
    staff = [],
    staffRoles = {},
    appeals = [],
    safetyRules = [],
    safetyConfig = null,
    importPrepared = null;
  const roles = {
    superadmin: "Super administrator",
    operations: "Operations",
    reviewer: "Reviewer",
    finance: "Finance",
    support: "Support",
  };
  const sections = {
    partners: "partners.read",
    preparation: "imports.read",
    comments: "comments.read",
    previews: "previews.read",
    assets: "imports.read",
    calls: "calls.read",
    imports: "imports.read",
    age: "age.read",
    ratings: "content.read",
    feedback: "feedback.read",
    invites: "invites.read",
    payments:"orders.finance",
    marketing: "metrics.read",
    commerce: "metrics.read",
    metrics: "metrics.read",
    overview: "summary.read",
    users: "users.read",
    characters: "characters.read",
    plans: "plans.read",
    orders: "orders.read",
    pricing: "pricing.read",
    reports: "reports.read",
    appeals: "appeals.read",
    growth: "growth.read",
    chat: "config.read",
    staff: "staff.read",
    audit: "audit.read",
    safety: "safety.read",
    hits: "safety.read",
  };
  const actions = {
    invite: "invites.write",
    "invite-toggle": "invites.write",
    character: "characters.write",
    plan: "plans.write",
    rule: "pricing.write",
    growth: "growth.write",
    sessions: "users.sessions",
    "cancel-order": "orders.cancel",
    refund: "orders.finance",
    dispute: "orders.finance",
    staff: "staff.write",
    "staff-password": "staff.write",
    "staff-sessions": "staff.write",
    user: "users.write",
    "order-note": "orders.note",
    report: "reports.write",
    appeal: "appeals.write",
    "safety-rule": "safety.write",
    "safety-config": "safety.write",
    "safety-import": "safety.write",
    "safety-baseline": "safety.write",
    "safety-apply": "safety.write",
    "safety-advanced-baseline": "safety.write",
  };
  const field = (label, name, value = "", type = "text", attrs = "") =>
    `<label class="form-field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
  const area = (label, name, value = "", max = 1000) =>
    `<label class="form-field">${label}<textarea name="${name}" maxlength="${max}">${esc(value)}</textarea></label>`;
  const select = (label, name, choices, value) =>
    `<label class="form-field">${label}<select name="${name}">${choices.map(([v, l]) => `<option value="${v}" ${v === value ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  const check = (label, name, value) =>
    `<label class="checkline"><input name="${name}" type="checkbox" ${value ? "checked" : ""}>${label}</label>`;
  const button = (action, id, label) =>
    actions[action] && !can(actions[action]) && !["user", "report"].includes(action)
      ? ""
      : `<button type="button" class="btn secondary small" data-action="manage-${action}" data-id="${esc(id)}">${label}</button>`;
  const reason = () => field("Operation reason", "reason", "", "text", 'required maxlength="500"');
  const statusOptions = {
    users: [
      ["", "All statuses"],
      ["active", "active"],
      ["suspended", "suspended"],
    ],
    characters: [
      ["", "All statuses"],
      ["published", "published"],
      ["draft", "draft"],
      ["archived", "archived"],
    ],
    orders: [
      ["", "All statuses"],
      ["pending", "pending"],
      ["paid", "paid"],
      ["cancelled", "cancelled"],
      ["refunded", "refunded"],
    ],
  };
  const nav = () => window.adminNav(current, sections, can);
  const filter = () =>
    `<form id="manage-filter" class="toolbar">${field("Search", "q", filters[current].q, "search", 'maxlength="200"')}${select("Status", "status", statusOptions[current], filters[current].status)}${
      current === "characters"
        ? select(
            "Persona review status",
            "persona_status",
            [
              ["", "All statuses"],
              ["draft", "Draft persona"],
              ["reviewed", "Reviewed persona"],
              ["refined", "Refined persona"],
            ],
            filters.characters.persona_status || "",
          ) +
          select(
            "Sort",
            "sort",
            [
              ["rank", "Sort rank"],
              ["popular", "Popular in last 30 days"],
            ],
            filters.characters.sort || "rank",
          )
        : ""
    }<button class="btn" type="submit">Search</button></form>`;
  const pager = (d) =>
    `<div class="row"><span>${d.total} records · ${d.page} / ${d.pages}</span>${d.page > 1 ? button("page", d.page - 1, "Previous") : ""}${d.page < d.pages ? button("page", d.page + 1, "Next") : ""}</div>`;
  const query = (section) => new URLSearchParams(filters[section]).toString();
  const table = (heads, rows) =>
    `<div class="table-wrap"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows || `<tr><td colspan="${heads.length}">No records found</td></tr>`}</tbody></table></div>`;
  const userText = (x) => `<span translate="no">${esc(x)}</span>`;
  function form(kind, id, version, body) {
    if (actions[kind] && !can(actions[kind])) return '<p class="muted">Read only</p>';
    return `<form id="manage-form" class="stack" data-kind="${kind}" data-id="${esc(id || "")}" data-version="${version || 1}">${body}${reason()}<p class="form-error" role="alert"></p><button class="btn" type="submit">Save changes</button></form>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-feedback-page]");
    if (!b) return;
    feedbackPage = Number(b.dataset.feedbackPage);
    await render();
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "feedback-filter") return;
    e.preventDefault();
    feedbackStatus = e.target.elements.status.value;
    feedbackPage = 1;
    await render();
  });
  document.addEventListener("submit", async (e) => {
    if (!e.target.matches(".feedback-admin")) return;
    e.preventDefault();
    const f = e.target,
      b = f.querySelector("button");
    b.disabled = true;
    try {
      await api("/api/admin/feedback/" + f.dataset.id, {
        method: "PATCH",
        body: { ...Object.fromEntries(new FormData(f)), version: Number(f.dataset.version) },
      });
      await render();
      toast("已保存 / Saved");
    } catch (err) {
      f.querySelector(".form-error").textContent = err.message;
    } finally {
      b.disabled = false;
    }
  });
  const ctx = {
    get current() {
      return current;
    },
    set current(v) {
      current = v;
    },
    get api() {
      return api;
    },
    get feedbackPage() {
      return feedbackPage;
    },
    set feedbackPage(v) {
      feedbackPage = v;
    },
    get feedbackStatus() {
      return feedbackStatus;
    },
    set feedbackStatus(v) {
      feedbackStatus = v;
    },
    get select() {
      return select;
    },
    get esc() {
      return esc;
    },
    get area() {
      return area;
    },
    get reason() {
      return reason;
    },
    get can() {
      return can;
    },
    get query() {
      return query;
    },
    get inviteCodes() {
      return inviteCodes;
    },
    set inviteCodes(v) {
      inviteCodes = v;
    },
    get button() {
      return button;
    },
    get field() {
      return field;
    },
    get filters() {
      return filters;
    },
    get table() {
      return table;
    },
    get userText() {
      return userText;
    },
    get date() {
      return date;
    },
    get pager() {
      return pager;
    },
    get staffQuery() {
      return staffQuery;
    },
    set staffQuery(v) {
      staffQuery = v;
    },
    get staff() {
      return staff;
    },
    set staff(v) {
      staff = v;
    },
    get staffRoles() {
      return staffRoles;
    },
    set staffRoles(v) {
      staffRoles = v;
    },
    get roles() {
      return roles;
    },
    get safetyRules() {
      return safetyRules;
    },
    set safetyRules(v) {
      safetyRules = v;
    },
    get safetyConfig() {
      return safetyConfig;
    },
    set safetyConfig(v) {
      safetyConfig = v;
    },
    get metricsFilter() {
      return metricsFilter;
    },
    set metricsFilter(v) {
      metricsFilter = v;
    },
    get growth() {
      return growth;
    },
    set growth(v) {
      growth = v;
    },
    get rules() {
      return rules;
    },
    set rules(v) {
      rules = v;
    },
    get appeals() {
      return appeals;
    },
    set appeals(v) {
      appeals = v;
    },
    get operationsPanel() {
      return operationsPanel;
    },
    get filter() {
      return filter;
    },
    get commentsUI() {
      return commentsUI;
    },
    get previewsUI() {
      return previewsUI;
    },
    get characters() {
      return characters;
    },
    set characters(v) {
      characters = v;
    },
    get images() {
      return images;
    },
    set images(v) {
      images = v;
    },
    get plans() {
      return plans;
    },
    set plans(v) {
      plans = v;
    },
    get money() {
      return money;
    },
    get modal() {
      return modal;
    },
    get form() {
      return form;
    },
    get check() {
      return check;
    },
    get toast() {
      return toast;
    },
    get importPrepared() {
      return importPrepared;
    },
    set importPrepared(v) {
      importPrepared = v;
    },
    get render() {
      return render;
    },
    get syncSafetyFields() {
      return syncSafetyFields;
    },
    get refresh() {
      return refresh;
    },
  };
  const { peoplePage } = window["admin-people"](ctx);
  const { controlsPage } = window["admin-controls"](ctx);
  const { catalogPage } = window["admin-catalog"](ctx);
  const { click } = window["admin-actions"](ctx);
  const { syncSafetyFields } = window["admin-forms"](ctx);
  const partnerUI = window.partnerAdmin({ api, can, esc, money, render, toast, modal });
  async function page(section) {
    current = Object.hasOwn(sections, section) ? section : "overview";
    if (!can(sections[current])) return `${nav()}<p role="alert">Staff permission required</p>`;
    let body = "";
    if (current === "partners") body = await partnerUI.page();
    if (current === "assets") body = await assetLibraryUI.page();
    if (current === "calls") body = await callPoolUI.page();
    if (current === "imports") body = await importsUI.page();
    if (current === "preparation") body = await importsUI.preparation();
    if (current === "age") body = await ageUI.admin(can);
    if (current === "ratings") body = await ageUI.ratings(can);
    if (!body) body = await peoplePage();

    if (!body) body = await controlsPage();

    if (!body) body = await catalogPage();

    return `${nav()}<section class="admin-workspace">${body}</section>`;
  }

  return { page, click };
};
