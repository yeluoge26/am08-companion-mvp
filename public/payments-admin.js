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
  window.paymentUpdate=async(f,button)=>{
    const body=Object.fromEntries(new FormData(f));
    body.action=button.value;
    if(body.action==="issue"){body.count=Number(body.count);body.days=Number(body.days);}
    button.disabled=true;
    try{
      const r=await ctx.api("/api/admin/payments",{method:"POST",body});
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
  return `<section translate="no"><h1>${t[0]}</h1><div class="panel"><h2>USDT · ${t[17]}</h2>
    ${d.networks.map(n=>`<p>${e(n.chain)} · ${t[{unconfigured:14,invalid:15,configured:16}[n.status]]} · ${t[13]} ${n.remaining}</p>`).join("")}</div>
    <form class="panel payment-admin stack"><label>${t[1]}<select name="plan">${d.plans.map(p=>`<option value="${e(p.id)}">${e(p.id)} · ${e(p.currency)} ${(p.amount/10**new Intl.NumberFormat("en",{style:"currency",currency:p.currency}).resolvedOptions().maximumFractionDigits).toFixed(2)}</option>`).join("")}</select></label>
    <label>${t[2]}<input name="count" type="number" min="1" max="100" value="1" required></label>
    <label>${t[3]}<input name="days" type="number" min="1" max="730" value="90" required></label>
    <p>${t[5]}</p><button class="btn" value="issue">${t[4]}</button><textarea readonly hidden rows="6"></textarea><button data-saved hidden type="button" class="btn secondary">✓ ${t[18]}</button><span role="alert"></span></form>
    <h2>${t[18]}</h2>${table(["ID",t[9],t[1],t[10],t[11],t[12],t[6]],cards)}
    <h2>${t[19]}</h2>${table([t[12],"USDT",t[10],"TXID"],d.invoices.map(i=>[e(i.oid),e(i.chain)+" "+(i.units/1e6).toFixed(2),e(i.status),e(i.tx||"—")]))}</section>`;
};
document.addEventListener("click",e=>{
  if(e.target.matches(".payment-admin [data-saved]")) location.reload();
});
document.addEventListener("submit",e=>{
  if(!e.target.matches(".payment-admin"))return;
  e.preventDefault();
  if(e.submitter)window.paymentUpdate(e.target,e.submitter);
});
