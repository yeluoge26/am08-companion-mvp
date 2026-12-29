window.paymentLabels=()=>({
  zh:"卡密与收款|商品|数量|有效天数|生成未售卡密|卡密只显示一次，请妥善保存。收到线下款项后按编号激活，再交给用户。|外部收款流水号|确认已收款并激活|作废未售卡|卡密尾号|状态|到期|订单|可分配地址|待配置|配置无效|已配置|只读核验|最近 200 张卡密|最近 100 笔 USDT 订单|未售|可兑换|已兑换|已作废|已过期",
  en:"Prepaid cards & USDT|Product|Count|Days|Issue inactive cards|Shown once. Save securely. Activate by ID after collecting payment before delivery.|Sale reference|Confirm receipt & activate|Void unused card|Suffix|State|Expires|Order|Unused addresses|Not configured|Invalid|Configured|Read only|Latest 200 cards|Latest 100 USDT orders|Issued|Active|Redeemed|Void|Expired",
  vi:"Thẻ và USDT|Gói|Số lượng|Số ngày|Tạo thẻ|Mã chỉ hiện một lần. Lưu an toàn, kích hoạt sau khi nhận tiền.|Mã giao dịch|Đã thu tiền, kích hoạt|Hủy thẻ|Đuôi mã|Trạng thái|Hết hạn|Đơn|Địa chỉ còn lại|Chưa cấu hình|Sai cấu hình|Đã cấu hình|Chỉ đọc|200 thẻ mới nhất|100 đơn USDT|Chưa bán|Đã bật|Đã đổi|Đã hủy|Hết hạn",
  ja:"プリペイド・USDT|商品|枚数|日数|発行|コードは一度のみ表示。安全に保存し、入金確認後に有効化。|入金番号|入金確認・有効化|無効化|末尾|状態|期限|注文|未使用アドレス|未設定|設定エラー|設定済み|読み取り専用|最新200件|最新100件 USDT|未販売|利用可|使用済|無効|期限切れ",
  ko:"선불권 및 USDT|상품|수량|기간|발급|코드는 한 번 표시됩니다. 안전하게 보관하고 입금 후 활성화하세요.|입금 번호|입금 확인 및 활성화|폐기|끝자리|상태|만료|주문|남은 주소|미설정|오류|설정됨|읽기 전용|최근 200개|최근 USDT 100건|미판매|사용 가능|사용 완료|폐기|만료"
}[window.CandyI18n.locale.slice(0,2)]).split("|");
window.paymentPage=async ctx=>{
  const t=paymentLabels(),e=ctx.esc,d=await ctx.api("/api/admin/payments");
  const table=(headers,rows)=>`<div class="table-wrap"><table><thead><tr>${headers.map(h=>"<th>"+h+"</th>").join("")}</tr></thead><tbody>${rows.map(row=>"<tr>"+row.map(v=>"<td>"+v+"</td>").join("")+"</tr>").join("")}</tbody></table></div>`;
  const w=({
    zh:"只读地址池|批量导入公开地址，每行一个|导入|启用|停用|待支付|余额|累计到账|异常订单|查看截图|核验并补单|驳回|核对依据（至少四个字符）|链上流水|仅接受实际链上确认，核对金额、地址与订单号后操作",
    en:"Read-only pool|Public addresses, one per line|Import|Enable|Disable|Pending|Balance|Received|Payment reviews|View image|Verify and credit|Reject|Reason (4+ characters)|Transfers|Check order, amount and address. On-chain proof required.",
    ja:"読取専用アドレス|公開アドレスを1行に1件|追加|有効|停止|未払い|残高|累計|要確認|画像|確認して付与|却下|理由（4文字以上）|入金履歴|注文番号・金額・アドレスとチェーン上の入金を確認してください",
    ko:"읽기 전용 주소|줄마다 공개 주소 하나|등록|활성화|중지|미결제|잔액|누적 입금|검토|사진 보기|확인 및 지급|거부|사유 4자 이상|입금 내역|주문, 금액, 주소와 온체인 입금을 확인하세요",
    vi:"Địa chỉ chỉ đọc|Mỗi dòng một địa chỉ công khai|Nhập|Bật|Tắt|Chờ|Số dư|Đã nhận|Xét duyệt|Xem ảnh|Xác nhận và cấp|Từ chối|Lý do (4 ký tự)|Giao dịch|Kiểm tra đơn, số tiền, địa chỉ và xác nhận trên chuỗi"
  }[window.CandyI18n.locale.slice(0,2)]).split("|");
  function fmt(x){return v=>{if(v==null)return "—";const s=String(v).padStart(x.decimals+1,"0");return s.slice(0,-x.decimals)+"."+s.slice(-x.decimals).replace(/0+$/,"").padEnd(2,"0");};}
  const wallets=d.networks.filter(n=>n.automatic).map(n=>`<section class="panel"><h3>${e(n.network)} · ${n.remaining}</h3>
    ${d.canManage?`<form class="payment-admin stack" data-pool="${n.chain}"><input type="hidden" name="chain" value="${n.chain}"><textarea name="addresses" required placeholder="${w[1]}"></textarea><button value="import" class="btn">${w[2]}</button><span role="alert"></span></form>`:""}
    ${table(["Address",w[5],w[6],w[7],t[10]],d.pool.filter(a=>a.chain===n.chain).map(a=>[e(a.address),a.active,fmt(a)(a.balance),fmt(a)(a.received),e(a.problem||a.checked||"—")+(d.canManage?`<form class="payment-admin"><input type="hidden" name="pid" value="${a.pid}"><input type="hidden" name="chain" value="${n.chain}"><input type="hidden" name="enabled" value="${1-a.enabled}"><button class="btn small" value="toggle">${w[3+a.enabled]}</button><span role="alert"></span></form>`:"")]))}</section>`).join("");
  const reviews=`<h2>${w[8]}</h2><p>${w[14]}</p>${d.claims.map(c=>`<form class="payment-admin panel stack" data-case="${e(c.cid)}">
    <strong>${e(c.oid)} · ${e(c.chain)} · ${(c.units/1e6).toFixed(2)} USDT · ${e(c.state)}</strong><code>${e(c.address)}</code>
    <input type="hidden" name="cid" value="${e(c.cid)}"><button formnovalidate class="btn secondary" value="previewReceipt">${w[9]}</button><img hidden alt="receipt" style="max-width:100%">
    ${c.state==="pending"?`<input name="tx" placeholder="TXID" value="${e(c.hint||"")}"><input required minlength="4" name="note" placeholder="${w[12]}"><button class="btn" value="approve">${w[10]}</button><button class="btn secondary" value="reject">${w[11]}</button>`:e(c.note||"—")}<span role="alert"></span></form>`).join("")}
    <h2>${w[13]}</h2>${table(["Network","Address","USDT",t[10],t[12],"TXID","UTC"],d.transfers.map(x=>[e(x.chain),e(x.address),fmt(x)(x.raw),e(x.outcome),e(x.oid||"—"),e(x.tx),e(x.occurred)]))}`;
  window.paymentUpdate=async(f,button)=>{
    const body=Object.fromEntries(new FormData(f));
    body.action=button.value;
    if(body.action==="toggle"){body.pid=Number(body.pid);body.enabled=Number(body.enabled);}
    if(body.action==="issue"){body.count=Number(body.count);body.days=Number(body.days);}
    button.disabled=true;
    try{
      const r=await ctx.api("/api/admin/payments",{method:"POST",body});
      if(body.action==="previewReceipt"){
        const img=f.querySelector("img");
        if(r.image){img.src="data:image/jpeg;base64,"+r.image;img.hidden=false;}
        else f.querySelector("[role=alert]").textContent="—";
        button.disabled=false;return;
      }
      if(r.cards){
        const out=f.querySelector("textarea");
        out.value=r.cards.map(c=>c.id+"  "+c.code).join("\n");
        out.hidden=false;
        out.focus();out.select();
        f.querySelector("[data-saved]").hidden=false;
        return;
      }
      await ctx.render();
    }catch(err){f.querySelector("[role=alert]").textContent=err.message;button.disabled=false;}
  };
  const cards=d.cards.map(c=>{
    const expired=Date.parse(c.expires)<=Date.now()&&["issued","active"].includes(c.state);
    const state=expired?t[24]:t[20+["issued","active","redeemed","void"].indexOf(c.state)];
    const action=c.state==="issued"&&!expired?`<form class="payment-admin stack"><input type="hidden" name="id" value="${e(c.id)}"><input name="sale" required placeholder="${t[6]}" maxlength="80"><button class="btn small" value="activate">${t[7]}</button><button formnovalidate class="btn small secondary" value="void">${t[8]}</button><span role="alert"></span></form>`:e(c.sale||"—");
    return [e(c.id),e(c.tail),e(c.plan),state,e(c.expires.slice(0,10)),e(c.oid||"—"),action];
  });
  return `<section translate="no"><h1>${t[0]}</h1><div class="panel"><h2>USDT · ${d.usdtDisabled?({zh:"收款已关闭",en:"Payments disabled",ja:"入金停止中",ko:"결제 중지",vi:"Đã tắt thanh toán"}[window.CandyI18n.locale.slice(0,2)]):t[17]}</h2>
    ${d.networks.map(n=>`<p>${e(n.chain)} · ${t[{unconfigured:14,invalid:15,configured:16}[n.status]]} · ${n.automatic?e(n.network):t[13]+" "+n.remaining}</p>`).join("")}</div>
    ${wallets?`<h2>${w[0]}</h2>${wallets}${reviews}`:""}
    <form class="panel payment-admin stack"><label>${t[1]}<select name="plan">${d.plans.map(p=>`<option value="${e(p.id)}">${e(p.id)} · ${e(p.currency)} ${(p.amount/10**new Intl.NumberFormat("en",{style:"currency",currency:p.currency}).resolvedOptions().maximumFractionDigits).toFixed(2)}</option>`).join("")}</select></label>
    <label>${t[2]}<input name="count" type="number" min="1" max="100" value="1" required></label>
    <label>${t[3]}<input name="days" type="number" min="1" max="730" value="90" required></label>
    <p>${t[5]}</p><button class="btn" value="issue">${t[4]}</button><textarea readonly hidden rows="6"></textarea><button data-saved hidden type="button" class="btn secondary">✓ ${t[18]}</button><span role="alert"></span></form>
    <h2>${t[18]}</h2>${table(["ID",t[9],t[1],t[10],t[11],t[12],t[6]],cards)}
    <h2>${t[19]} </h2>${table([t[12],"USDT",t[10],"TXID"],d.invoices.map(i=>[e(i.oid),e(i.chain)+" "+(i.units/1e6).toFixed(2),e(i.status),e(i.tx||"—")]))}</section>`;
};
document.addEventListener("click",e=>{
  if(e.target.matches(".payment-admin [data-saved]")) location.reload();
});
document.addEventListener("submit",e=>{
  if(!e.target.matches(".payment-admin"))return;
  e.preventDefault();
  if(e.submitter)window.paymentUpdate(e.target,e.submitter);
});
