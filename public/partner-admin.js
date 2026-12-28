window.partnerAdmin = ({ api, can, render, toast, modal }) => {
  const path = "/api/admin/partners";
  const { table, detail, esc, status, money } = PartnerView;
  let agents = [];
  const labels = {
    create: "创建代理",
    update: "编辑",
    reset: "重置密码",
    approved: "批准",
    rejected: "拒绝",
    settled: "登记线下结算",
    view: "查看",
    reviewFlag: "复核",
  };
  const button = (action, id = "") =>
    `<button type="button" class="btn secondary small" data-partner="${action}" data-key="${esc(id)}">${labels[action]}</button>`;
  async function page() {
    const d = await api(path);
    agents = d.partners;
    return `<div class="stack"><section class="panel stack"><h2>代理管理</h2><div class="row"><a href="/partner/" class="btn secondary" target="_blank" rel="noopener">代理登录</a>${can("*") ? button("create") : ""}<input id="agent-filter" type="search" placeholder="搜索名称、邮箱或推广码"></div>
 <div id="agents">${table(
   ["名称", "邮箱", "推广码", "上级", "比例", "注册", "状态", "操作"],
   agents.map((a) => [
     esc(a.name),
     esc(a.email),
     '<code title="' + a.code + '">' + a.code.slice(0, 8) + "…</code>",
     esc(agents.find((x) => x.code === a.parent)?.name || "—"),
     a.bps / 100 + "%",
     a.signups,
     a.active ? "正常" : "已停用",
     button("view", a.code) + (can("*") ? button("update", a.code) + button("reset", a.code) : ""),
   ]),
 )}</div></section>
 <section class="panel stack"><h2>风控复核</h2><p class="muted">代理邮箱自邀和同浏览器重复注册不计推广。单代理一小时内达到 10 次有效注册，暂停结算直至复核。复核前可先停用异常代理。</p>
 ${table(
   ["时间 UTC", "代理", "原因", "处理"],
   d.flags.map((f) => [
     f.created.slice(0, 16),
     esc(f.name) + " · " + f.code.slice(0, 8),
     { self: "代理邮箱自邀", repeat: "重复注册", burst: "注册量异常" }[f.reason],
     f.reviewed ? esc(f.note) : can("*") ? button("reviewFlag", f.id) : "待复核",
   ]),
 )}</section>
 <section class="panel stack"><h2>结算审核</h2><p class="muted">待办优先，最多显示 500 条。仅登记外部凭证，系统不会转账。</p>${table(
   ["申请时间 UTC", "代理", "金额", "状态", "说明", "操作"],
   d.requests.map((r) => [
     r.created.slice(0, 16),
     esc(r.name) + " · " + r.code.slice(0, 8),
     money(r.amount, r.currency),
     status(r.status),
     esc(r.note),
     can("partners.settle") && ["pending", "approved"].includes(r.status)
       ? button(r.status === "pending" ? "approved" : "settled", r.id) + button("rejected", r.id)
       : "",
   ]),
 )}</section></div>`;
  }
  document.addEventListener("input", (e) => {
    if (e.target.id === "agent-filter")
      for (const row of document.querySelectorAll("#agents tbody tr"))
        row.hidden = !(row.textContent + (row.querySelector("code")?.title || ""))
          .toLowerCase()
          .includes(e.target.value.toLowerCase());
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-partner]");
    if (!b) return;
    const { partner: action, key } = b.dataset,
      p = agents.find((x) => x.code === key);
    try {
      if (action === "view") {
        async function show() {
          const d = await api(path + "?code=" + key);
          modal(p.name, detail(d));
          mountPartnerGrowth(document.querySelector("#modal .growth"), d, {
            campaign: can("*")
              ? async (body) => {
                  await api(path, { method: "POST", body: { action: "campaign", code: key, ...body } });
                  await show();
                }
              : null,
            statement: (month) => api(path + "?code=" + key + "&month=" + encodeURIComponent(month)),
          });
        }
        return await show();
      }
      const field = (label, name, type = "text", attrs = "") =>
        `<label class="form-field">${label}<input required name="${name}" type="${type}" ${attrs}></label>`;
      let fields = "";
      if (action === "create") fields += field("名称", "name") + field("邮箱", "email", "email");
      if (["create", "reset"].includes(action))
        fields += field(
          "独立登录密码（至少 12 位）",
          "password",
          "password",
          'autocomplete="new-password" minlength="12"',
        );
      if (["update", "create"].includes(action))
        fields += field(
          "佣金比例 %（仅对以后确认的订单生效）",
          "rate",
          "number",
          'min="0" max="100" step=".01" value="' + (p ? p.bps / 100 : "") + '"',
        );
      if (["create", "update"].includes(action))
        fields += `<label class="form-field">上级代理（最多三级，按比例差额分佣）<select name="parent"><option value="">无上级</option>${agents
          .filter((x) => x.code !== key)
          .map(
            (x) =>
              '<option value="' +
              x.code +
              '" ' +
              (x.code === p?.parent ? "selected" : "") +
              ">" +
              esc(x.name) +
              " · " +
              x.bps / 100 +
              "%</option>",
          )
          .join("")}</select></label>`;
      if (action === "update")
        fields +=
          '<label><input type="checkbox" name="active" ' + (p.active ? "checked" : "") + ">启用代理</label>";
      if (!fields)
        fields =
          "<p>" +
          esc(b.closest("tr").cells[1].textContent) +
          " · " +
          esc(b.closest("tr").cells[2].textContent) +
          "</p>" +
          field(action === "settled" ? "已线下结算的唯一凭证号（不会自动付款）" : "审核说明", "note");
      modal(
        labels[action],
        `<form class="stack" id="partner-admin-form">${fields}<p class="form-error"></p><button class="btn">确认</button></form>`,
      );
      document.querySelector("#partner-admin-form").onsubmit = async (ev) => {
        ev.preventDefault();
        const f = ev.currentTarget,
          body = Object.fromEntries(new FormData(f));
        if (body.rate) {
          body.bps = Math.round(Number(body.rate) * 100);
          delete body.rate;
        }
        if (action === "update") body.active = f.elements.active.checked;
        f.querySelector("button").disabled = true;
        try {
          await api(path, { method: "POST", body: { action, ...body, code: key, id: key, key } });
          f.closest("dialog").close();
          f.reset();
          await render();
        } catch (err) {
          f.querySelector(".form-error").textContent = err.message;
          f.querySelector("button").disabled = false;
        }
      };
    } catch (err) {
      toast(err.message);
    }
  });
  return { page };
};
