(() => {
  const { detail, esc, money } = PartnerView;
  const root = document.querySelector("#portal"),
    language = document.querySelector("#language"),
    error = document.querySelector("[role=alert]");
  const dict = {
    zh: "代理登录|邮箱|密码|登录|退出|修改密码|新密码（至少 12 位）|申请结算|刷新",
    en: "Partner portal|Email|Password|Sign in|Sign out|Change password|New password (12+ characters)|Request settlement|Refresh",
    ja: "代理店ログイン|メール|パスワード|ログイン|ログアウト|パスワード変更|新しいパスワード（12文字以上）|精算を申請|更新",
    ko: "파트너 로그인|이메일|비밀번호|로그인|로그아웃|비밀번호 변경|새 비밀번호 (12자 이상)|정산 신청|새로 고침",
    vi: "Cổng đối tác|Email|Mật khẩu|Đăng nhập|Đăng xuất|Đổi mật khẩu|Mật khẩu mới (ít nhất 12 ký tự)|Yêu cầu quyết toán|Làm mới",
  };
  let csrf = "",
    t;
  const initial = localStorage.partnerLang || navigator.language.slice(0, 2);
  language.value = dict[initial] ? initial : "en";
  language.onchange = () => {
    localStorage.partnerLang = language.value;
    render();
  };
  async function api(path, body) {
    const r = await fetch("/api/partner/" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    return d;
  }
  async function render() {
    document.documentElement.lang = language.value;
    t = dict[language.value].split("|");
    error.textContent = "";
    try {
      const d = await api("me");
      csrf = d.csrf || "";
      root.innerHTML = d.partner
        ? `<div class="row"><h1>${esc(d.partner.name)}</h1><button class="btn secondary" id="reload">${t[8]}</button><button class="btn secondary" id="exit">${t[4]}</button></div>${detail(d, true)}
 <details class="panel"><summary>${t[5]}</summary><form id="password" class="stack"><label class="form-field">${t[2]}<input name="current" type="password" autocomplete="current-password" required></label><label class="form-field">${t[6]}<input name="password" type="password" autocomplete="new-password" required minlength="12"></label><button class="btn">${t[5]}</button></form></details>`
        : `<form id="login" class="auth panel stack"><h1>${t[0]}</h1><label class="form-field">${t[1]}<input type="email" name="email" required autocomplete="username"></label><label class="form-field">${t[2]}<input type="password" name="password" required autocomplete="current-password"></label><button class="btn">${t[3]}</button></form>`;
      if (d.partner)
        mountPartnerGrowth(root.querySelector(".growth"), d, {
          cost: async (body) => {
            await api("cost", body);
            await render();
          },
          campaign: async (body) => {
            await api("campaign", body);
            await render();
          },
          statement: (month) => api("statement", { month }),
        });
    } catch (e) {
      error.textContent = e.message;
    }
  }
  async function act(path, body, b) {
    b.disabled = true;
    try {
      await api(path, body);
      await render();
    } catch (e) {
      error.textContent = e.message;
      error.scrollIntoView();
      b.disabled = false;
    }
  }
  root.onsubmit = (e) => {
    e.preventDefault();
    act(e.target.id, Object.fromEntries(new FormData(e.target)), e.target.querySelector("button"));
  };
  root.onclick = (e) => {
    const b = e.target;
    if (b.id === "reload") render();
    if (b.id === "exit") act("logout", {}, b);
    if (b.dataset.currency) {
      const amount = Number(b.dataset.amount),
        currency = b.dataset.currency;
      if (confirm(t[7] + " · " + money(amount, currency) + "?")) act("request", { amount, currency }, b);
    }
  };
  render();
})();
