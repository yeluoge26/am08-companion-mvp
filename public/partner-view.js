window.PartnerView = (() => {
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const money = (amount, cc) => {
    const f = new Intl.NumberFormat(document.documentElement.lang, {
      style: "currency",
      currency: cc,
      currencyDisplay: "code",
    });
    return esc(f.format(amount / 10 ** f.resolvedOptions().maximumFractionDigits));
  };
  const table = (headers, rows) =>
    `<div class="table-wrap partner-table"><table><thead><tr>${headers.map((x) => "<th>" + x + "</th>").join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((cell, i) => '<td data-label="' + esc(headers[i]) + '">' + cell + "</td>").join("") + "</tr>").join("") || '<tr><td colspan="' + headers.length + '">—</td></tr>'}</tbody></table></div>`;
  const lang = {
    zh: "推广链接|首次访问|注册|佣金比例|结算余额|冻结中|申请中|已结算|可申请|申请结算|佣金明细|日期|渠道|订单金额|佣金|解冻日期|结算记录|金额|状态|备注或凭证|待审核|已批准|已拒绝|已结算|最近 100 条 · UTC|首次有效来源保留 30 天。佣金按确认订单计算，冻结 7 天。申请仅供人工核算，不会自动转账。",
    en: "Referral links|First visits|Signups|Rate|Balances|On hold|Requested|Settled|Available|Request settlement|Commissions|Date|Channel|Order|Commission|Release date|Requests|Amount|Status|Note or receipt|Pending|Approved|Rejected|Settled|Last 100 · UTC|First touch lasts 30 days. Confirmed commissions are held for 7 days. Manual settlement only.",
    ja: "紹介リンク|初回訪問|登録|料率|残高|保留|申請中|精算済み|申請可能|精算申請|報酬明細|日付|経路|注文額|報酬|解除日|精算履歴|金額|状態|備考・証憑|審査中|承認済み|却下|精算済み|直近100件 · UTC|初回の紹介は30日間有効。確定報酬は7日間保留されます。自動送金はありません。",
    ko: "추천 링크|첫 방문|가입|수수료율|잔액|보류|신청 중|정산 완료|신청 가능|정산 신청|수수료 내역|날짜|채널|주문 금액|수수료|해제일|정산 내역|금액|상태|비고 또는 증빙|검토 중|승인|거절|정산 완료|최근 100건 · UTC|최초 유입은 30일간 유효하며 확정 수수료는 7일간 보류됩니다. 자동 송금은 없습니다.",
    vi: "Liên kết giới thiệu|Lượt đầu|Đăng ký|Tỷ lệ|Số dư|Tạm giữ|Đã yêu cầu|Đã quyết toán|Khả dụng|Yêu cầu quyết toán|Hoa hồng|Ngày|Kênh|Đơn hàng|Hoa hồng|Ngày mở khóa|Lịch sử|Số tiền|Trạng thái|Ghi chú hoặc chứng từ|Chờ duyệt|Đã duyệt|Từ chối|Đã quyết toán|100 mục gần nhất · UTC|Ghi nhận nguồn đầu tiên trong 30 ngày. Hoa hồng được giữ 7 ngày. Không tự động chuyển tiền.",
  };
  const status = (s, t = lang.zh.split("|")) =>
    t[20 + ["pending", "approved", "rejected", "settled"].indexOf(s)];
  function backupLabel() {
    return ({zh:"机器人按钮备用入口",vi:"Dự phòng qua bot",ja:"ボタン経由（予備）",ko:"봇 버튼으로 열기 (예비)"})[document.documentElement.lang.slice(0,2)] || "Backup via bot button";
  }
  function detail(d, portal = false) {
    const t = (lang[document.documentElement.lang.slice(0, 2)] || lang.en).split("|");
    const channel = { web: "Web", telegram: "Telegram Bot", mini: "Mini App" };
    return `<section class="panel stack"><h2>${t[0]} · ${t[3]} ${d.partner.bps / 100}%</h2><p class="muted">${t[25]}</p>
 ${d.channels.map((c, i) => `<label class="form-field">${channel[c.channel]}　·　${t[1]} ${c.visits}　·　${t[2]} ${c.signups}<input readonly value="${esc(d.links[i])}"></label>`).join("")}
 ${d.links[3] ? `<label class="form-field">${backupLabel()}<input readonly value="${esc(d.links[3])}"></label>` : ""}</section>
 <div class="growth stack"></div><section class="panel stack"><h2>${t[4]}</h2>${table(
   [...t.slice(5, 9), ""],
   d.balances.map((b) => [
     ...["frozen", "reserved", "settled", "available"].map((k) => money(b[k], b.currency)),
     portal && !d.marketing.hold && b.available > 0 && !b.reserved
       ? `<button class="btn" data-currency="${esc(b.currency)}" data-amount="${b.available}">${t[9]}</button>`
       : "",
   ]),
 )}</section>
 <section class="panel stack"><h2>${t[16]}</h2><small>${t[24]}</small>${table(
   [t[11], ...t.slice(17, 20)],
   d.requests.map((r) => [
     r.created.slice(0, 10),
     money(r.amount, r.currency),
     status(r.status, t),
     esc(r.note),
   ]),
 )}</section>
 <section class="panel stack"><h2>${t[10]}</h2><small>${t[24]}</small>${table(
   [...t.slice(11, 14), t[3], t[14], t[15]],
   d.entries.map((e) => [
     e.created.slice(0, 10),
     channel[e.channel] + (e.depth ? " · L" + (e.depth + 1) : ""),
     money(e.gross, e.currency),
     e.bps / 100 + "%",
     money(e.amount, e.currency),
     e.available.slice(0, 10),
   ]),
 )}</section>`;
  }
  document.addEventListener("click", (e) => {
    if (e.target.matches("input[readonly]")) e.target.select();
  });
  return { backupLabel, detail, status, table, esc, money };
})();
