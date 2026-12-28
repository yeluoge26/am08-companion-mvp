window.promoLabels=()=>({
  zh:"营销中心|全部|近7天注册|从未结算|有未退款付款|会员已过期|沉默7天|首购优惠|优惠码|站内召回|角色优惠|活动标题（用户可见）|商品|折扣百分比（填 10 即减 10%）|分群|召回沉默天数 / 角色累计成功回复数|官方角色 ID|名额（0 不限）|开始（本地时间，空为立即）|结束（本地时间）|创建并启用|暂停|启用|活动|入队|领券|曝光|点击|意向|曝光后7天内聊天|订单|已结算|退款|净收款|曝光至结算|状态|未开始|已结束|已暂停|进行中|活动按账号去重，按最优优惠执行，不叠加。分群可重叠。站内消息仅在用户返回后展示，后续聊天不代表由活动带来。|类型|无活动|关闭提醒",
  en:"Campaigns|All|New 7d|Never paid|Paying|Expired|Inactive 7d|First order|Coupon|In-app win-back|Character offer|Public title|Product|Percent off|Segment|Days inactive / successful replies|Official character ID|Cap (0 unlimited)|Local start (optional)|Local end|Launch|Pause|Enable|Campaign|Queued|Claimed|Viewed|Clicked|Interest|Chat within 7d|Orders|Settled|Refunds|Net|View to paid|Status|Scheduled|Ended|Paused|Active|Unique accounts. Best discount only. Segments overlap. In-app notices appear on return. Follow-up chat is not causal evidence.|Type|No campaigns|Dismissed",
  vi:"Tiếp thị|Tất cả|Mới 7 ngày|Chưa trả|Đã trả|Hết hạn|Vắng 7 ngày|Đơn đầu|Mã giảm|Mời quay lại|Ưu đãi nhân vật|Tên công khai|Sản phẩm|% giảm|Nhóm|Ngày vắng / số lần trả lời|ID nhân vật|Giới hạn (0 vô hạn)|Bắt đầu (giờ địa phương)|Kết thúc|Tạo và bật|Dừng|Bật|Chương trình|Hàng đợi|Đã nhận|Xem|Nhấp|Quan tâm|Chat trong 7 ngày|Đơn|Đã trả|Hoàn|Thu ròng|Xem → trả|Trạng thái|Chưa bắt đầu|Kết thúc|Tạm dừng|Đang chạy|Tính theo tài khoản. Chỉ ưu đãi tốt nhất. Nhóm có thể trùng. Chỉ hiển thị khi quay lại, không chứng minh nguyên nhân.|Loại|Chưa có|Đã ẩn",
  ja:"販促管理|全員|新規7日|未決済|決済済|期限切れ|休眠7日|初回|クーポン|再訪案内|キャラ特典|表示名|商品|割引率 %|対象|休眠日数 / 返信数|公式キャラID|上限（0 無制限）|開始（現地）|終了（現地）|作成・有効化|停止|有効化|施策|配信待ち|取得|表示|クリック|関心|7日内チャット|注文|決済|返金|純入金|表示→決済|状態|予定|終了|停止中|実施中|アカウント別、最大割引のみ。対象重複あり。再訪時に表示し、その後の会話は因果関係を示しません。|種類|なし|非表示",
  ko:"마케팅|전체|신규 7일|미결제|결제|만료|휴면 7일|첫 구매|쿠폰|복귀 안내|캐릭터 할인|공개 제목|상품|할인율 %|대상|휴면 일수 / 답변 수|공식 캐릭터 ID|한도 (0 무제한)|시작 (현지)|종료 (현지)|생성 및 시작|중지|활성화|캠페인|대기|발급|노출|클릭|관심|7일 내 채팅|주문|결제|환불|순수입|노출→결제|상태|예정|종료|중지됨|진행 중|계정별 최대 할인 하나만 적용합니다. 그룹은 중복될 수 있습니다. 재방문 후 표시되며 인과관계를 뜻하지 않습니다.|유형|없음|닫음"
}[window.CandyI18n.locale.slice(0,2)].split("|"));
window.promoPage=async ctx=>{
  const d=await ctx.api("/api/admin/marketing"),t=window.promoLabels(),e=ctx.esc;
  const kinds=["first","coupon","recall","role","firstPack","renewal"],write=ctx.can("marketing.write");
  const l=({
    zh:"首次购买积分|会员续费|Telegram 主动召回|已订阅|允许推送|间隔天数|每人尝试上限|开始小时|结束小时（不含）|保存|发送成功|失败|打开商城|7 天内聊天|7 天内意向|7 天内付费|推送服务未运行|发送成功指 Telegram API 接受。仅统计从专属链接打开后的行为，付费不含退款。|打开率",
    en:"First credit pack|Renewal|Telegram reminders|Subscribed|Enable|Days between|Max attempts per user|Start hour|End hour (exclusive)|Save|Accepted|Failed|Opened|7d chats|7d interest|7d paid|Worker offline|Accepted by Telegram. Actions after tracked opens only. Refunded orders excluded.|Open rate",
    vi:"Gói điểm đầu|Gia hạn|Nhắc Telegram|Đăng ký|Bật|Cách ngày|Số lần tối đa|Giờ bắt đầu|Giờ kết thúc|Lưu|Đã gửi|Lỗi|Mở|Chat 7 ngày|Quan tâm 7 ngày|Trả tiền 7 ngày|Đã tắt|Telegram đã nhận. Chỉ tính sau mở liên kết, trừ hoàn tiền.|Tỷ lệ mở",
    ja:"初回ポイント|更新|Telegram 再訪通知|購読|有効|間隔（日）|上限回数|開始時|終了時（未満）|保存|受付|失敗|開封|7日会話|7日関心|7日決済|停止中|Telegram受付分。リンク経由の行動のみ。返金除外。|開封率",
    ko:"첫 포인트|갱신|Telegram 복귀 알림|구독|활성화|간격(일)|시도 한도|시작 시|종료 시(제외)|저장|전송|실패|열기|7일 채팅|7일 관심|7일 결제|비활성|Telegram 접수 기준. 링크를 연 후의 행동만 집계하며 환불 제외.|열람률"
  }[window.CandyI18n.locale.slice(0,2)]).split("|");
  const kindName=i=>i<4?t[7+i]:l[i-4];
  const field=(i,html)=>`<label class="form-field">${t[i]}${html}</label>`;
  const form=write?`<form id="promo-form" class="panel stack"><div class="growth-fields">
    ${field(41,'<select name="kind">'+kinds.map((v,i)=>`<option value="${v}">${kindName(i)}</option>`).join("")+'</select>')}
    ${field(11,'<input required name="name" maxlength="60">')}
    ${field(12,'<select name="plan">'+d.plans.map(p=>`<option value="${e(p.id)}">${e(p.name)} · ${e(p.id)}</option>`).join("")+'</select>')}
    ${field(13,'<input required type="number" name="percent" min="1" max="90" value="10">')}
    ${field(14,'<select name="segment">'+d.groups.slice(0,5).map((g,i)=>`<option value="${g.key}">${t[i+1]}</option>`).join("")+'</select>')}
    ${field(8,'<input name="code" pattern="[A-Za-z0-9_\\-]{4,32}" placeholder="AM08VIP">')}
    ${field(15,'<input type="number" name="threshold" min="1" max="365" value="7">')}
    ${field(16,'<input name="cid" list="promo-roles" placeholder="cl-…"><datalist id="promo-roles">'+d.roles.map(r=>`<option value="${e(r.id)}">${e(r.name)}</option>`).join("")+'</datalist>')}
    ${field(17,'<input type="number" name="cap" min="0" max="1000000" value="0">')}
    ${field(18,'<input type="datetime-local" name="starts">')}
    ${field(19,'<input type="datetime-local" name="expires" required>')}
    </div><button class="btn" type="submit">${t[20]}</button></form>`:"";
  const rows=d.campaigns.map(c=>{
    const sum=k=>c.sales.reduce((n,v)=>n+v[k],0);
    const status=c.expires<=d.time?37:!c.active?38:c.starts>d.time?36:39;
    const segment=c.kind==="firstPack"?l[0]:t[1+d.groups.findIndex(g=>g.key===c.segment)];
    const info=[kindName(kinds.indexOf(c.kind)),c.plan,c.kind==="recall"?c.threshold+"d":segment,c.code,c.cid,c.kind==="role"&&c.threshold,c.cap&&"≤"+c.cap].filter(Boolean).map(e).join(" · ");
    const dates=[c.starts,c.expires].map(x=>new Date(x).toLocaleString()).join(" – ");
    const action=write && status!==37?`<button class="btn small secondary" data-toggle-promo="${c.id}" data-next="${!c.active}">${t[c.active?21:22]}</button>`:"";
    return `<tr><td><strong>${e(c.name)} · −${c.percent}%</strong><br>${info}<br>${dates}</td><td>${t[status]} ${action}</td>${[c.queued,c.claimed,c.viewed,c.clicked,c.interest,c.returned,c.dismissed,sum("orders"),sum("settled"),sum("refunds"),c.sales.map(s=>ctx.money(s.net,s.currency)).join(" · ")||"—",c.viewed?(100*sum("settled")/c.viewed).toFixed(1)+"%":"—"].map(v=>"<td>"+v+"</td>").join("")}</tr>`;
  }).join("");
  const reminders=d.campaigns.filter(c=>c.kind==="recall").map(c=>{
    const r=d.push.rules.find(x=>x.campaign===c.id)||{};
    const num=(i,k,v,min,max)=>`<label class="form-field">${l[i]}<input type="number" name="${k}" min="${min}" max="${max}" required value="${v}"></label>`;
    const summary=[r.sent,r.failed,r.opened,r.chats,r.intents,r.paid].map((v,i)=>`<span>${l[10+i]} <strong>${v||0}</strong></span>`).join(" · ");
    return `<article class="panel"><h3>${e(c.name)} · UTC</h3><form class="push-rule" data-campaign="${c.id}">
      <fieldset class="growth-fields" ${write?"":"disabled"}>
        <label><input type="checkbox" name="enabled" ${r.enabled?"checked":""}> ${l[4]}</label>
        ${num(5,"cooldown",r.cooldown??7,1,90)}${num(6,"maximum",r.maximum??1,1,5)}
        ${num(7,"firstHour",r.first_hour??5,0,23)}${num(8,"lastHour",r.last_hour??12,1,24)}
        <button class="btn small" type="submit">${l[9]}</button>
      </fieldset></form><p>${summary} · ${l[18]} ${r.sent?(100*r.opened/r.sent).toFixed(1)+"%":"—"}</p></article>`;
  }).join("");
  window.promoSave=async (body,b)=>{
    b.disabled=true;
    try{await ctx.api("/api/admin/marketing",{method:"POST",body});await ctx.render();}
    catch(err){document.querySelector("#promo-error").textContent=err.message;b.disabled=false;}
  };
  return `<section translate="no"><h1>${t[0]}</h1><div class="growth-fields">${d.groups.map((g,i)=>`<div class="panel">${t[i+1]}<h2>${g.n}</h2></div>`).join("")}</div>
    <p class="muted">${t[40]}</p><p role="alert" id="promo-error"></p>${form}
    <div class="table-wrap"><table><thead><tr>${[23,35,24,25,26,27,28,29,43,30,31,32,33,34].map(i=>"<th>"+t[i]+"</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>${rows?"":t[42]}
    <h2>${l[2]} · ${l[3]} ${d.push.subscribers}</h2>
    <p class="muted">${d.push.enabled?"":l[16]} ${l[17]} /reminders · /stop</p>${reminders||t[42]}</section>`;
};
document.addEventListener("change",e=>{
  if(!e.target.matches("#promo-form [name=kind]"))return;
  const f=e.target.form,k=e.target.value;
  for(const [name,on] of Object.entries({code:k==="coupon",cid:k==="role",threshold:["recall","role"].includes(k),segment:["role","coupon"].includes(k)})){
    const el=f.elements[name];
    el.disabled=!on;
    el.required=on;
    el.closest("label").hidden=!on;
  }
});
document.addEventListener("submit",e=>{
  if(e.target.matches(".push-rule")){
    e.preventDefault();
    const f=e.target;
    const b={action:"push",campaign:f.dataset.campaign,enabled:f.elements.enabled.checked};
    for(const k of ["cooldown","maximum","firstHour","lastHour"])b[k]=Number(f.elements[k].value);
    window.promoSave(b,f.querySelector("button"));
    return;
  }
  if(e.target.id!=="promo-form")return;
  e.preventDefault();
  const b=Object.fromEntries(new FormData(e.target));
  for(const k of ["cap","threshold","percent"])if(k in b)b[k]=Number(b[k]);
  for(const k of ["starts","expires"])if(b[k])b[k]=new Date(b[k]).toISOString();
  window.promoSave(b,e.target.querySelector("button"));
});
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-toggle-promo]");
  if(b)window.promoSave({action:"toggle",id:b.dataset.togglePromo,active:b.dataset.next==="true"},b);
});