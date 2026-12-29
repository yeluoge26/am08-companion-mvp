const adminLabels = {
  metrics: "Operations data",
  overview: "Overview",
  users: "User management",
  preparation: "全目录准备与审核",
  comments: "角色评论审核",
  previews: "角色聊天预览",
  assets: "素材迁移清单",
  calls: "数字人容量与计费",
  imports: "card.land 样板",
  age: "22 岁访问审批",
  ratings: "角色内容分级",
  feedback: "用户反馈 / Feedback",
  invites: "Invitation codes",
  characters: "Official characters",
  plans: "Plans and pricing",
  orders: "Order management",
  pricing: "Token consumption rules",
  reports: "Content reports",
  appeals: "User appeals",
  safety: "Content safety rules",
  hits: "Safety hit records",
  growth: "Relationship growth",
  chat: "Chat operations",
  staff: "Staff accounts",
  audit: "Access audit",
};
(() => {
  const groups = [
    "commerce marketing metrics overview users feedback invites",
    "characters previews comments preparation imports assets growth",
    "calls chat",
    "orders payments plans pricing partners",
    "reports appeals safety hits age ratings",
    "staff audit",
  ];
  const copy = {
    "zh-CN":
      "运营中心|角色与内容|对话服务|财务与渠道|信任与安全|系统管理|搜索菜单|全部功能|代理管理|没有匹配的栏目",
    en: "Operations|Characters|Conversations|Finance & partners|Trust & safety|System|Search menu|All sections|Partners|No matching sections",
    vi: "Vận hành|Nhân vật|Hội thoại|Tài chính & đối tác|An toàn|Hệ thống|Tìm mục|Tất cả|Đối tác|Không có kết quả",
    ja: "運営|キャラクター|会話|財務・提携|安全管理|システム|メニュー検索|すべての機能|代理店|該当なし",
    ko: "운영|캐릭터|대화|재무 및 제휴|안전|시스템|메뉴 검색|전체 메뉴|파트너|검색 결과 없음",
  };
  const labels = () => (copy[window.CandyI18n.locale] || copy.en).split("|");
  window.adminNav = (current, permissions, can) => {
    const t = labels();
    adminLabels.payments=window.paymentLabels()[0];
    adminLabels.marketing = window.promoLabels()[0];
    adminLabels.commerce = window.commerceText()[0];
    adminLabels.partners = t[8];
    const html = groups
      .map((list, i) => {
        const entries = list.split(" ").filter((k) => permissions[k] && can(permissions[k]));
        if (!entries.length) return "";
        return `<section><h3>${t[i]}</h3>${entries.map((k) => `<a href="#admin/${k}" ${current === k ? 'class="active" aria-current="page"' : ""}>${adminLabels[k]}</a>`).join("")}</section>`;
      })
      .join("");
    return `<aside class="ops-sidebar"><button type="button" aria-expanded="false" aria-controls="ops-menu" id="ops-toggle">☰　${t[7]}　·　${adminLabels[current]}</button><nav id="ops-menu" class="admin-tabs"><input type="search" aria-label="${t[6]}" placeholder="${t[6]}">${html}<p hidden>${t[9]}</p></nav></aside>`;
  };
  document.addEventListener("input", (e) => {
    if (!e.target.matches("#ops-menu input")) return;
    const menu = e.target.closest("nav");
    const value = e.target.value.trim().toLowerCase();
    for (const a of menu.querySelectorAll("a")) a.hidden = !a.textContent.toLowerCase().includes(value);
    for (const g of menu.querySelectorAll("section")) g.hidden = !g.querySelector("a:not([hidden])");
    menu.querySelector("p").hidden = !!menu.querySelector("a:not([hidden])");
  });
  document.addEventListener("click", (e) => {
    const toggle = document.querySelector("#ops-toggle");
    if (!toggle) return;
    if (e.target === toggle)
      toggle.setAttribute("aria-expanded", toggle.getAttribute("aria-expanded") !== "true");
    else if (e.target.closest("a") || !e.target.closest(".ops-sidebar"))
      toggle.setAttribute("aria-expanded", "false");
  });
})();
