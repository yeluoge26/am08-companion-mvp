window.commerceText = () => ({
  zh:"商业经营|注册账号|邀请码兑换|新建订单|结算订单|结算总额|退款|净收款|付费人数|每付费用户结算额|转化漏斗|访问|角色详情|打开聊天|额度提示|查看商城|选择商品|独立会话|按顺序进入|上步转化|角色经营|角色|成功回复|失败|关联注册|关联结算|商品意向|查询|暂无记录|按当前标签页去重，最长 24 小时。顺序漏斗只统计依次完成各步骤的会话。商品选择不代表付款。|开始采集|关联注册取同一会话注册前最后浏览的角色，结算取下单前 7 天最后成功聊天的官方角色。按结算日及退款日分别统计，不含成本。|搜索角色|全部币种分别统计",
  en:"Commerce|Registrations|Invite redemptions|Orders created|Settled orders|Gross receipts|Refunds|Net receipts|Payers|Gross per payer|Conversion funnel|Visit|Profile|Chat opened|Quota notice|Store|Plan selected|Sessions|In sequence|Step rate|Character performance|Character|Replies|Failed|Linked signups|Linked gross|Product interest|Apply|No records|Per tab, up to 24 hours. Sequential counts require all prior steps. Selections are not payments.|Tracking since|Signups use the last viewed character in the session. Gross uses the last successful chat within 7 days before ordering, official characters only. Settlement and refund dates are independent. Costs excluded.|Find a character|Currencies shown separately",
  vi:"Kinh doanh|Đăng ký|Đổi mã|Đơn mới|Đơn đã trả|Tổng thu|Hoàn tiền|Thu ròng|Người trả tiền|Thu mỗi người trả|Phễu chuyển đổi|Truy cập|Hồ sơ|Mở chat|Hết lượt|Cửa hàng|Chọn gói|Phiên|Đúng thứ tự|Tỷ lệ bước|Hiệu quả nhân vật|Nhân vật|Phản hồi|Lỗi|Đăng ký liên quan|Thu liên quan|Gói quan tâm|Lọc|Chưa có dữ liệu|Từng tab tối đa 24 giờ. Phễu yêu cầu đủ bước theo thứ tự. Chọn gói chưa phải thanh toán.|Bắt đầu|Đăng ký theo nhân vật xem cuối. Tổng thu theo chat thành công cuối trong 7 ngày trước đơn với nhân vật chính thức. Tính theo ngày thu và hoàn riêng, chưa trừ chi phí.|Tìm nhân vật|Tách theo tiền tệ",
  ja:"収益分析|登録|招待利用|新規注文|決済済み|総入金|返金|純入金|課金者|課金者単価|転換ファネル|訪問|詳細|チャット開始|上限表示|ストア|商品選択|セッション|順次到達|前段階比|キャラクター分析|キャラクター|返信|失敗|関連登録|関連入金|商品への関心|絞り込み|データなし|タブごとに最長24時間。順次到達には全手順が必要です。選択は決済に含みません。|計測開始|登録は直前の閲覧、総入金は注文前7日間の最後の成功チャットで公式キャラに関連付けます。入金日と返金日別、費用控除前。|キャラ検索|通貨別",
  ko:"매출 분석|가입|초대 코드 사용|새 주문|결제 주문|총 수입|환불|순수입|결제자|결제자당 금액|전환 퍼널|방문|프로필|채팅 열기|한도 안내|상점|상품 선택|세션|순차 도달|단계 전환율|캐릭터 성과|캐릭터|답변|실패|관련 가입|관련 결제|상품 관심|조회|기록 없음|탭별 최대 24시간. 순차 도달은 모든 이전 단계가 필요합니다. 선택은 결제가 아닙니다.|집계 시작|가입 직전 본 캐릭터와 주문 전 7일 내 마지막 성공 채팅 기준입니다. 공식 캐릭터만 표시합니다. 결제일과 환불일 별도, 비용 제외.|캐릭터 검색|통화별"
}[window.CandyI18n.locale.slice(0,2)].split("|"));
window.commerceDashboard = async ctx => {
  const t=window.commerceText(), esc=ctx.esc;
  const d=await ctx.api("/api/admin/commerce?"+new URLSearchParams(ctx.metricsFilter));
  ctx.metricsFilter={from:d.from,to:d.to};
  const table=(keys,rows)=>rows.length?`<div class="table-wrap"><table><thead><tr>${keys.map(i=>'<th>'+t[i]+'</th>').join("")}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")}</tbody></table></div>`:`<p class="muted">${t[28]}</p>`;
  const amount=(n,code)=>ctx.money(Math.round(n),code);
  const kpis=[d.registrations,d.redemptions,d.orders,d.money.reduce((a,v)=>a+v.paid,0)];
  const stats=kpis.map((n,i)=>`<article class="panel"><span class="muted">${t[i+1]}</span><h2>${n}</h2></article>`).join("");
  const cash=d.money.map(m=>[m.gross,m.refunds,m.gross-m.refunds].map(n=>amount(n,m.currency)).concat(m.payers,m.payers?amount(m.gross/m.payers,m.currency):"—"));
  const funnel=steps=>steps.map((f,i)=>{
    const prev=steps[i-1]?.ordered;
    return [t[f.stage==="signup"?1:i===6?3:i===7?4:11+i],f.total,`<progress max="${d.funnel[0].ordered||1}" value="${f.ordered}"></progress> ${f.ordered}`,prev?(100*f.ordered/prev).toFixed(1)+"%":"—"];
  });
  const roles=d.characters.sort((a,b)=>b.replies-a.replies||b.views-a.views).map(c=>[
    esc(c.name),c.views,c.opens,c.replies,c.failed,c.walls,c.signups,
    Object.entries(c.paid).map(([code,n])=>amount(n,code)).join(" · ")||"—"
  ]);
  return `<section translate="no"><h1>${t[0]}</h1>
    <form class="toolbar" id="metrics-filter">UTC <input type="date" required name="from" value="${d.from}"> — <input type="date" required name="to" value="${d.to}"><button class="btn">${t[27]}</button><span id="metrics-error" role="alert"></span></form>
    <div class="growth-fields">${stats}</div>
    <h2>${t[33]}</h2>${table([5,6,7,8,9],cash)}
    <h2>${t[10]}</h2><p class="muted">${t[30]} ${esc(d.started.slice(0,16).replace("T"," "))} UTC · ${t[29]}</p>
    <h3>${t[1]}</h3>${table([10,17,18,19],funnel(d.acquisition))}
    <h3>${t[4]}</h3>${table([10,17,18,19],funnel(d.funnel))}
    <h2>${t[26]}</h2>${table([16,17],d.plans.map(p=>[esc(p.name),p.n]))}
    <h2>${t[20]}</h2><p class="muted">${t[31]}</p>
    <input id="commerce-search" type="search" placeholder="${t[32]}" aria-label="${t[32]}">
    <div id="commerce-roles">${table([21,12,13,22,23,14,24,25],roles)}</div></section>`;
};
document.addEventListener("input",e=>{
  if(e.target.id!=="commerce-search") return;
  const q=e.target.value.trim().toLowerCase();
  for(const row of document.querySelectorAll("#commerce-roles tbody tr")) row.hidden=!row.cells[0].textContent.toLowerCase().includes(q);
});
