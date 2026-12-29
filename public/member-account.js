window["member-account"] = function (ctx) {
  function auth(register) {
    const [,target,role]=ctx.route();
    const next=target==="redeem"?"/redeem":target==="beta"?"/beta":target==="profile" && role?"/profile/"+encodeURIComponent(role):"";
    return `<div class="auth panel"><a class="brand" href="#home">AM08<span> Companion</span></a><h1>${register ? "Create your account" : "Welcome back"}</h1><div class="tabs"><a href="#login${next}" class="${!register ? "active" : ""}">Log in</a><a href="#register${next}" class="${register ? "active" : ""}">Sign up</a></div>${ctx.STATIC ? '<div class="notice">This is an offline demo. No real account is created and no password is stored.</div>' : ""}<form id="auth-form" class="stack" data-register="${register}">${register ? '<label class="form-field">Name<input name="name" autocomplete="nickname" required maxlength="60"></label>' : ""}<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label><label class="form-field">Password<input name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" minlength="${ctx.STATIC ? "1" : "12"}" maxlength="128" required><small>${ctx.STATIC ? "Use any demo value; it will not be saved." : "At least 12 characters."}</small></label>${register ? '<label class="checkline"><input type="checkbox" name="adult" required><span>I am at least 18 and agree to the <a class="pink" href="#legal">terms and privacy notice</a>.</span></label>' : ""}<p class="form-error" role="alert"></p><button class="btn wide" type="submit">${ctx.STATIC ? "Enter offline demo" : register ? "Create account" : "Log in"}</button></form><p class="muted tiny" style="margin-top:20px">${ctx.STATIC ? "Browser-local demo data is separate from MVP accounts." : "Need account recovery? Contact the deployment operator. Email recovery is not configured in this build."}</p></div>`;
  }
  function create() {
    const styleCharacters = ctx.characters.filter(
      (c) => !c.owner_id && c.style === ctx.draft.style && c.gender === ctx.draft.gender,
    );
    return `<div class="wizard"><h1>Create my AI Character</h1><p class="subtitle">Make a character that is uniquely yours</p><div class="stepper">${[0, 1, 2, 3].map((i) => `<span class="${i <= ctx.draft.step ? "active" : ""}"></span>`).join("")}</div>${
      ctx.draft.step === 0
        ? `<div class="row" style="justify-content:center"><button class="chip ${ctx.draft.gender === "female" ? "active" : ""}" data-action="choose-gender" data-value="female">♀ Girls</button><button class="chip ${ctx.draft.gender === "male" ? "active" : ""}" data-action="choose-gender" data-value="male">♂ Guys</button><button class="chip ${ctx.draft.gender === "other" ? "active" : ""}" data-action="choose-gender" data-value="other">其他</button><button class="chip ${ctx.draft.gender === "unspecified" ? "active" : ""}" data-action="choose-gender" data-value="unspecified">未说明</button></div><div class="identity-fields"><label class="form-field">性取向<select id="draft-orientation">${ctx.orientationOptions(ctx.draft.orientation)}</select></label><small class="muted">可选择未说明，不根据性别或外貌推断。</small></div><div class="style-options">${[
            "Realistic",
            "Anime",
            "Illustration",
            "Other",
          ]
            .map((style) => {
              const c =
                ctx.characters.find((c) => c.style === style && c.gender === ctx.draft.gender) ||
                ctx.characters.find((c) => c.style === style);
              return `<button class="style-choice ${ctx.draft.style === style ? "selected" : ""}" data-action="choose-style" data-value="${style}"><img src="${ctx.image(c?.image)}" alt="${style} character style"><span>${style}</span></button>`;
            })
            .join("")}</div>`
        : ctx.draft.step === 1
          ? `<div class="panel stack"><h2>Appearance</h2><p class="muted">Choose a portrait from the local library. Image generation will be connected later.</p><div class="portrait-options">${(styleCharacters.length
              ? styleCharacters
              : ctx.characters.filter((c) => !c.owner_id)
            )
              .slice(0, 24)
              .map(
                (c) =>
                  `<button class="${ctx.draft.image === c.image ? "selected" : ""}" data-action="choose-image" data-value="${ctx.image(c.image)}" aria-label="Choose ${ctx.esc(c.name)} portrait"><img src="${ctx.image(c.image)}" alt="${ctx.esc(c.name)}"></button>`,
              )
              .join(
                "",
              )}</div><label class="form-field">Age<input type="number" id="draft-age" min="18" max="100" value="${ctx.draft.age}"></label></div>`
          : ctx.draft.step === 2
            ? `<form id="character-details" class="panel stack"><h2>Personality</h2><label class="form-field">Name<input id="draft-name" name="name" maxlength="60" required placeholder="Give your character a name" value="${ctx.esc(ctx.draft.name)}"></label><label class="form-field">Personality<select id="draft-personality">${["Friendly", "Creative", "Thoughtful", "Adventurous", "Playful", "Calm"].map((p) => `<option value="${p}" ${ctx.draft.personality === p ? "selected" : ""}>${p}</option>`).join("")}</select></label><label class="form-field">About your character<textarea id="draft-description" maxlength="1000" placeholder="Interests, background and conversation style">${ctx.esc(ctx.draft.description)}</textarea></label><div class="notice">Voice generation is not connected in this version.</div></form>`
            : `<div class="profile-layout"><img class="profile-photo" src="${ctx.image(ctx.draft.image)}" alt="Character preview"><div class="profile-details"><h2><span translate="no">${ctx.esc(ctx.draft.name)}</span></h2><div class="tags"><span class="tag">${ctx.draft.style}</span><span class="tag">${ctx.draft.age} years</span><span class="tag">性取向：${ctx.esc(ctx.orientationLabels[ctx.draft.orientation] || "未说明")}</span><span class="tag">${ctx.esc(ctx.draft.personality)}</span></div><p class="muted">${ctx.esc(ctx.draft.description || "Your new companion.")}</p><div class="notice">Your character will be private to your account. The selected portrait comes from the existing local library.</div></div></div>`
    }<div class="wizard-actions">${ctx.draft.step > 0 ? '<button class="btn secondary" data-action="wizard-back">Back</button>' : ""}<button class="btn" data-action="${ctx.draft.step === 3 ? "save-character" : "wizard-next"}">${ctx.draft.step === 3 ? "Create Character" : "Next"}</button></div></div>`;
  }
  const promoCopy=()=>({
    zh:"优惠码|领取|已领取，同一商品自动使用最优优惠，不叠加。|查看优惠|关闭|首购|限时优惠|有效至|该优惠码无效或当前不可用",
    en:"Coupon|Claim|Claimed. The best offer per item applies. No stacking.|View offer|Dismiss|First order|Offer|Until|Invalid or unavailable coupon",
    vi:"Mã giảm giá|Nhận|Đã nhận. Chỉ áp dụng ưu đãi tốt nhất cho mỗi sản phẩm.|Xem ưu đãi|Đóng|Đơn đầu|Ưu đãi|Đến|Mã không hợp lệ hoặc đã hết",
    ja:"クーポン|取得|取得しました。商品ごとに最大割引のみ適用されます。|特典を見る|閉じる|初回|限定特典|期限|コードは利用できません",
    ko:"쿠폰|받기|등록 완료. 상품별 최대 할인만 적용됩니다.|혜택 보기|닫기|첫 구매|특가|기한|사용할 수 없는 쿠폰입니다"
  }[window.CandyI18n.locale.slice(0,2)]).split("|");
  const send=(id,event)=>ctx.api("/api/offers",{method:"POST",body:{id,event}});
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting && entry.target.isConnected){
      observer.unobserve(entry.target);
      send(entry.target.dataset.exposure,"viewed").catch(()=>{});
    }
  });
  window.showOffers=async(page,rid)=>{
    if(page==="chat" && document.querySelector("#messages [data-exposure]"))return;
    observer.disconnect();
    if(!ctx.me || ctx.STATIC) return;
    if(["home","explore","chat","profile"].includes(page)){
      const {offers}=await ctx.api("/api/offers");
      if(rid!==ctx.renderId)return;
      const cid=page==="chat"?document.querySelector("#message-form")?.dataset.character:page==="profile"?ctx.route()[1]:null;
      const c=offers.find(x=>!x.quiet && x.kind==="role" && x.cid===cid) ||
        (!cid && (offers.find(x=>!x.quiet && x.kind==="recall") || offers.find(x=>!x.quiet && ["renewal","first","firstPack"].includes(x.kind))));
      if(!c || document.querySelector(".notice[data-exposure]"))return;
      const path=ctx.featureState.betaMode?(c.pack?"beta/tokens":"beta"):(c.pack?"tokens":"premium");
      if(!ctx.routeEnabled(path.split("/")[0]))return;
      const t=promoCopy();
      const box=document.createElement("aside");
      box.className="notice toolbar";
      box.translate=false;
      box.dataset.exposure=c.id;
      box.innerHTML=`<strong>${ctx.esc(c.name)} · −${c.percent}%</strong><a class="btn small" href="#${path}">${t[3]}</a><button class="btn secondary small" type="button">${t[4]}</button>`;
      box.querySelector("a").onclick=()=>{send(c.id,"clicked").catch(()=>{});};
      box.querySelector("button").onclick=()=>{box.remove();send(c.id,"dismissed").catch(()=>{});};
      if(page==="chat"){
        const log=document.querySelector("#messages");
        if(!log)return;
        const atBottom=log.scrollHeight-log.clientHeight-log.scrollTop<50;
        log.append(box);
        if(atBottom)log.scrollTop=log.scrollHeight;
      }
      else document.querySelector(".main .content")?.prepend(box);
    }
    document.querySelectorAll("[data-exposure]").forEach(el=>observer.observe(el));
  };
  document.addEventListener("submit",async e=>{
    if(e.target.id!=="claim-promo")return;
    e.preventDefault();
    const f=e.target,t=promoCopy();
    f.querySelector("button").disabled=true;
    try{
      const r=await ctx.api("/api/offers",{method:"POST",body:{event:"claim",code:f.elements.code.value}});
      const path=ctx.featureState.betaMode?(r.pack?"beta/tokens":"beta"):(r.pack?"tokens":"premium");
      if(location.hash==="#"+path)await ctx.render();else ctx.go(path);
      ctx.toast(t[2]);
    }catch{f.querySelector("[role=alert]").textContent=t[8];}
    finally{f.querySelector("button").disabled=false;}
  });
  function labels() {
    return ({
      zh:"会员权益|积分商城|积分|个月|周|会员期内文字畅聊，受公平使用及服务容量限制。|积分包不含会员时长。视频通话按接通时间扣费，实际费率以通话确认页为准。|内测期间仅展示价格，不会扣款或自动续费。|我感兴趣|已记录意向|未创建订单，未扣款。可使用邀请码领取对应权益。|查看订单详情|本次赠送|当前余额|有效至|暂无在售商品|每月约|推荐|兑换邀请码|当前未开放支付，不会生成订单。|已记录选择，未下单或扣款。|积分仅用于平台内消费。|方案|购买前确认|不自动续费",
      en:"Membership|Credit store|credits|months|weeks|Text chat during membership is subject to fair use and capacity.|Packs exclude membership. Video is billed by connected time at the rate shown before calling.|Beta prices only. No charge or automatic renewal.|I'm interested|Interest recorded|No order or charge. Redeem an invitation for its benefits.|Review order|Included|Balance|Valid until|No items available|Approx. per month|Recommended|Redeem invitation|Payments are unavailable. No order will be created.|Selection recorded. No order or charge.|Credits are for use on this platform only.|Plan|Review purchase|No automatic renewal",
      vi:"Quyền lợi thành viên|Cửa hàng điểm|điểm|tháng|tuần|Chat văn bản theo giới hạn sử dụng hợp lý và công suất dịch vụ.|Gói điểm không kèm thành viên. Video tính theo thời gian kết nối và giá trước cuộc gọi.|Giá thử nghiệm, không thu tiền hay tự gia hạn.|Tôi quan tâm|Đã ghi nhận|Không tạo đơn hay thu tiền. Dùng mã mời để nhận quyền lợi.|Xem đơn|Tặng kèm|Số dư|Có hạn đến|Chưa có gói|Mỗi tháng khoảng|Đề xuất|Đổi mã mời|Chưa mở thanh toán, không tạo đơn.|Đã ghi nhận, không tạo đơn hay thu tiền.|Điểm chỉ dùng trên nền tảng.|Gói|Xác nhận|Không tự gia hạn",
      ja:"会員特典|ポイントショップ|ポイント|か月|週間|会員のテキストチャットには公平利用とサービス容量の制限があります。|ポイントに会員期間は含まれません。ビデオは接続時間に応じて通話前の表示料金で計算します。|ベータ版の参考価格です。請求・自動更新はありません。|興味あり|関心を記録しました|注文・請求はありません。招待コードで特典を受け取れます。|注文確認|付与|残高|有効期限|商品はありません|月額目安|おすすめ|招待コードを使う|決済未対応のため注文は作成されません。|選択を記録しました。注文・請求はありません。|ポイントはサービス内限定です。|プラン|購入確認|自動更新なし",
      ko:"회원 혜택|포인트 상점|포인트|개월|주|회원 텍스트 채팅은 공정 사용 및 서비스 용량 제한이 적용됩니다.|포인트에는 회원권이 없습니다. 영상은 통화 전 표시된 요율로 연결 시간만큼 차감됩니다.|베타 가격입니다. 결제나 자동 갱신은 없습니다.|관심 있어요|관심 등록 완료|주문이나 결제는 없습니다. 초대 코드를 사용하세요.|주문 확인|지급|잔액|유효 기간|상품 없음|월 평균|추천|초대 코드 사용|결제가 중지되어 주문이 생성되지 않습니다.|선택이 기록되었습니다. 주문이나 결제는 없습니다.|포인트는 플랫폼에서만 사용 가능합니다.|요금제|구매 확인|자동 갱신 없음"
    }[window.CandyI18n.locale.slice(0,2)]).split("|");
  }
  const payText=()=>({
    zh:"卡密兑换|没有 USDT 也可以用卡密。输入已购买的卡密，核对商品后兑换。|核对商品|确认兑换|兑换成功，权益已到账|卡密无效、未激活、已过期或已使用|登录后兑换|转账前请核对网络、地址和准确金额。仅支持指定网络的 USDT，超时或金额不符请联系客服，切勿重复转账。|核验到账|等待链上确认|已到账|与订单不符，请核对交易|有效至|仅兑换已激活卡密，不自动续费。|我的兑换与收款记录|确认使用此网络|支付",
    en:"Redeem prepaid code|No USDT required. Enter a purchased code and review the product.|Review|Redeem|Benefits applied|Invalid, inactive, expired or used code|Sign in to redeem|Verify the network, address and exact USDT amount. If late or incorrect, contact support. Do not pay twice.|Verify|Pending confirmation|Confirmed|Transfer mismatch|Valid until|Activated codes only. No automatic renewal.|Payment history|Confirm network|Pay",
    vi:"Đổi mã trả trước|Không cần USDT. Nhập mã đã mua và kiểm tra gói.|Kiểm tra|Xác nhận|Đã nhận|Mã không hợp lệ hoặc không khả dụng|Đăng nhập để đổi|Kiểm tra mạng, địa chỉ và số USDT. Nếu trễ hoặc sai, liên hệ hỗ trợ. Không gửi lại.|Xác minh|Chờ xác nhận|Đã nhận|Không khớp|Hạn|Chỉ mã đã kích hoạt. Không tự gia hạn.|Lịch sử|Xác nhận mạng|Thanh toán",
    ja:"プリペイドコード|USDT不要。購入済みコードを入力し商品を確認してください。|確認|交換|付与しました|利用できないコードです|ログインして交換|ネットワーク・アドレス・金額を確認。期限切れや誤りはサポートへ。再送金しないでください。|照合|確認待ち|入金済み|不一致|期限|有効なコードのみ。自動更新なし。|履歴|ネットワーク確認|支払い",
    ko:"선불 코드|USDT 없이 구매한 코드를 입력하고 상품을 확인하세요.|확인|사용|지급 완료|사용 불가 코드|로그인 후 사용|네트워크, 주소 및 금액을 확인하세요. 지연 또는 오류 시 고객센터에 문의하세요. 재송금하지 마세요.|조회|확인 중|입금 완료|불일치|기한|활성 코드만 사용 가능. 자동 갱신 없음.|내역|네트워크 확인|결제"
  }[window.CandyI18n.locale.slice(0,2)]).split("|");
  window.redeemLabel=()=>payText()[0];
  window.redeemPage=async()=>{
    const orders=ctx.me?(await ctx.api("/api/payments")).orders.filter(o=>o.method==="card"):[];
    return paymentPanel({orders},false);
  };
  const payment=body=>ctx.api("/api/payments",{method:"POST",body});
  document.addEventListener("submit",async e=>{
    const f=e.target;
    if(!f.matches(".pay-flow"))return;
    e.preventDefault();
    const t=payText(),button=f.querySelector("button.btn"),err=f.querySelector("[role=alert]");
    button.disabled=true;
    try{
      const b=Object.fromEntries(new FormData(f));
      if(b.action==="preview"){
        const {plan,tail,expires}=await payment(b);
        const unit=plan.cycleUnit==="week"?4:3;
        const summary=plan.kind==="tokens"?labels()[1]:plan.cycleCount+" "+labels()[unit];
        ctx.modal(t[0],`<section translate="no"><h3>${ctx.esc(plan.name)} · ${summary}</h3><p>${plan.tokens} ${labels()[2]}</p><p>•••• ${ctx.esc(tail)} · ${t[12]} ${ctx.date(expires)}</p><button class="btn wide" id="confirm-prepaid">${t[3]}</button><p role="alert"></p></section>`);
        f.reset();
        const confirm=document.querySelector("#confirm-prepaid");
        confirm.onclick=async()=>{
          confirm.disabled=true;
          try{
            await payment({action:"redeem",code:b.code,tail});
            document.querySelector("#modal").close();
            ctx.toast(t[4]);await ctx.render();
          }catch{confirm.nextElementSibling.textContent=t[5];}
        };
      }else if(b.action==="invoice"){
        await payment({...b,amount:Number(b.amount),planVersion:Number(b.planVersion)});
        await ctx.render();
      }else{
        const result=await payment(b);
        if(result.status==="confirmed"){ctx.toast(t[10]);await ctx.render();}
        else err.textContent=t[result.status==="pending"?9:11];
      }
    }catch(ex){err.textContent=f.elements.action.value==="preview"?t[5]:ex.message;}
    finally{button.disabled=false;}
  });
  const receiptText=()=>({
    zh:"已付款，未到账|上传付款截图|已提交核查|请按订单显示的两位小数准确转账，尾数优惠最多 0.09 USDT。|复制|截图只用于查找交易，以链上确认为准。|请上传不超过 2 MB 的付款截图",
    en:"Paid but not credited|Upload receipt|Submitted for review|Send the exact two-decimal amount shown. Discount up to 0.09 USDT.|Copy|Images only help locate transactions. On-chain confirmation required.|Upload an image up to 2 MB",
    ja:"支払い済み・未反映|画像を送信|確認中|小数点以下2桁まで表示額どおりに送金してください。最大0.09 USDT割引。|コピー|画像は検索用です。チェーン上の確認が必要です。|画像は2 MBまで",
    ko:"결제 후 미반영|영수증 전송|검토 중|표시된 소수점 두 자리 금액으로 송금하세요. 최대 0.09 USDT 할인.|복사|이미지는 조회용입니다. 온체인 확인이 필요합니다.|2 MB 이하 이미지",
    vi:"Đã trả nhưng chưa nhận|Gửi ảnh biên lai|Đang kiểm tra|Chuyển đúng số tiền hai chữ số thập phân. Giảm tối đa 0,09 USDT.|Sao chép|Ảnh chỉ hỗ trợ tra cứu. Cần xác nhận trên chuỗi.|Ảnh tối đa 2 MB"
  }[window.CandyI18n.locale.slice(0,2)]).split("|");
  const receiptForm=oid=>`<details><summary>${receiptText()[0]}</summary><form class="stack" data-receipt="${ctx.esc(oid)}">
    <small>${receiptText()[5]}</small><input type="file" accept="image/jpeg,image/png,image/webp" required>
    <button class="btn">${receiptText()[1]}</button><span role="status"></span></form></details>`;
  document.addEventListener("click",async e=>{
    const b=e.target.closest("[data-pay-copy]");
    if(b)try{await navigator.clipboard.writeText(b.dataset.payCopy);b.textContent="✓";}catch{b.textContent=b.dataset.payCopy;}
  });
  document.addEventListener("submit",async e=>{
    const f=e.target;
    if(!f.matches("[data-receipt]"))return;
    e.preventDefault();
    const file=f.querySelector("input").files[0],btn=f.querySelector("button"),status=f.querySelector("[role=status]");
    if(!file||file.size>2097152){status.textContent=receiptText()[6];return;}
    btn.disabled=true;
    try{
      const image=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
      const res=await payment({action:"receipt",oid:f.dataset.receipt,image});
      status.textContent=res.status==="paid"?payText()[10]:receiptText()[2];
      f.reset();
      if(res.status==="paid")await ctx.render();
    }catch(err){status.textContent=err.message;btn.disabled=false;}
  });
  let qrReady;
  if(!customElements.get("payment-qr"))customElements.define("payment-qr",class extends HTMLElement{
    connectedCallback(){
      const poll=async()=>{
        if(!this.isConnected)return;
        try{
          const d=await ctx.api("/api/payments");
          if(!this.isConnected)return;
          if(d.invoice?.oid!==this.dataset.oid || Date.now()>=Number(this.dataset.until)){
            if(d.orders.some(o=>o.id===this.dataset.oid&&o.status==="paid"))ctx.toast(payText()[10]);
            this.replaceChildren();
            await ctx.render();
            return;
          }
        }catch{}
        this.timer=setTimeout(poll,5000);
      };
      this.timer=setTimeout(poll,5000);
      qrReady??=new Promise((resolve,reject)=>{
        if(window.qrcode)return resolve();
        const s=document.createElement("script");
        s.src="/qr-vendor.js?v=1";s.onload=resolve;s.onerror=reject;document.head.append(s);
      });
      qrReady.then(()=>{
        const qr=window.qrcode(0,"M");
        qr.addData(this.dataset.address);qr.make();
        const n=qr.getModuleCount(),c=document.createElement("canvas");
        c.width=c.height=(n+8)*6;c.style.maxWidth="100%";
        const g=c.getContext("2d");
        g.fillStyle="white";g.fillRect(0,0,c.width,c.height);
        g.fillStyle="black";
        for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))g.fillRect((x+4)*6,(y+4)*6,6,6);
        this.replaceChildren(c);
        requestAnimationFrame(()=>{if(this.isConnected)c.scrollIntoView({block:"center",behavior:"instant"});});
      }).catch(()=>{qrReady=null;});
    }
    disconnectedCallback(){clearTimeout(this.timer);}
  });
  function paymentPanel(d,beta){
    const t=payText(),i=d.invoice;
    return `<section class="panel" translate="no"><h2>${t[0]}</h2><p>${t[1]}</p>
      ${ctx.me?`<form class="pay-flow stack"><input type="hidden" name="action" value="preview"><input type="password" name="code" autocomplete="off" aria-label="${t[0]}" required maxlength="64"><button class="btn">${t[2]}</button><span role="alert"></span></form>`:`<a class="btn" href="#login/redeem">${t[6]}</a>`}
      ${i?.network?`<article class="panel stack"><h3>TESTNET · ${ctx.esc(i.network)} · ${(i.units/1e6).toFixed(2)} TEST USDT</h3><code>ID · ${ctx.esc(i.oid)}</code><button data-pay-copy="${(i.units/1e6).toFixed(2)}">${receiptText()[4]} · ${(i.units/1e6).toFixed(2)}</button><p>${t[7]}</p><small style="overflow-wrap:anywhere">Token · ${ctx.esc(i.token)}</small><p>${t[12]} ${new Date(i.expires).toLocaleString()}</p><payment-qr data-address="${ctx.esc(i.address)}" data-oid="${ctx.esc(i.oid)}" data-until="${Date.parse(i.expires)}"></payment-qr><code style="overflow-wrap:anywhere">${ctx.esc(i.address)}</code><button data-pay-copy="${ctx.esc(i.address)}">${receiptText()[4]}</button><p role="status">${t[9]}</p>${receiptForm(i.oid)}</article>`:i?`<form class="pay-flow stack"><h3>${i.chain} · ${(i.units/1e6).toFixed(2)} USDT</h3><p>${t[7]}</p><p>${t[12]} ${new Date(i.expires).toLocaleString()}</p>
        ${Date.parse(i.expires)>Date.now()?`<input readonly value="${ctx.esc(i.address)}">`:""}
        <input type="hidden" name="action" value="verify"><input type="hidden" name="oid" value="${ctx.esc(i.oid)}"><input name="tx" placeholder="TXID" required maxlength="66"><button class="btn">${t[8]}</button><span role="alert"></span></form>`:""}
      ${d.orders?.length?`<details><summary>${t[14]}</summary>${d.orders.map(o=>`<p>${ctx.esc(o.method)} · ${ctx.esc(o.plan)} · ${ctx.esc(o.status)} · ${ctx.date(o.created)}${o.pooled?` · ${(o.units/1e6).toFixed(2)} USDT · ${ctx.esc(o.id)}`:""}</p>${o.pooled&&o.status==="pending"&&i?.oid!==o.id?receiptForm(o.id):""}`).join("")}</details>`:""}</section>`;
  }
  async function tokenStore() { return premium(true); }
  async function premium(pack = false) {
    const t=labels(), beta=ctx.featureState.betaMode;
    const disabled=beta || ctx.billingMode==="unavailable" || ctx.STATIC;
    const rule=pack && !ctx.STATIC ? (await ctx.api("/api/pricing/actions")).rules.find(r=>r.action==="call_second" && r.active) : null;
    const state=ctx.me && !ctx.STATIC ? await ctx.api("/api/me") : null;
    const {offers}=state?await ctx.api("/api/offers"):{offers:[]};
    const promo=promoCopy();
    const pay=state?await ctx.api("/api/payments"):{};
    const chains=(pay.networks||[]).filter(n=>n.remaining>0);
    const pt=payText();
    const sub=state?.subscription;
    const active=sub && ["active","non-renewing"].includes(sub.status) && Date.parse(sub.expires)>Date.now();
    const items=ctx.plans.filter(p=>(p.kind==="tokens")===pack).sort((a,b)=>a.amount-b.amount);
    const tabs=[beta?"beta":"premium",beta?"beta/tokens":"tokens"].map((path,i)=>
      !beta && !ctx.routeEnabled(path) ? "" : `<a class="btn ${Number(pack)===i?"":"secondary"}" href="#${path}">${t[i]}</a>`).join("");
    const cards=items.map(p=>{
      const offer=offers.find(o=>o.plan===p.id && o.version===p.version);
      const due=offer?.amount??p.amount;
      const count=p.cycleCount||p.months;
      const monthly=p.cycleUnit!=="week" && !pack && count>1;
      const title=pack?p.tokens+" "+t[2]:count+" "+t[p.cycleUnit==="week"?4:3];
      return `<article class="plan ${p.recommended?"featured":""}">
        <div class="deal">${p.recommended?t[17]:t[22]}</div><h2>${title}</h2>
         ${offer?`<p data-exposure="${offer.id}"><strong class="pink">${promo[offer.kind==="first"?5:6]} −${offer.percent}% · ${ctx.esc(offer.name)}</strong><br><s>${ctx.money(p.amount,p.currency)}</s> · ${promo[7]} ${ctx.date(offer.expires)}</p>`:""}
        <div class="price">${ctx.money(due,p.currency)}</div>
        ${monthly?`<p>${t[16]} ${ctx.money(Math.round(due/count),p.currency)}</p>`:""}
        <p>${pack?t[21]:t[12]+" "+p.tokens+" "+t[2]}</p>
        ${p.name!==String(p.tokens) && !["annual","quarterly","monthly"].includes(p.id)?`<p>${ctx.esc(p.name)}</p>`:""}
        ${p.benefits && p.benefits!=="Unlimited text chat\nPrivate characters"?`<p>${ctx.esc(p.benefits)}</p>`:""}
        ${!pay.invoice && chains.length && p.currency==="USD"?`<form class="pay-flow stack">
          <input type="hidden" name="action" value="invoice"><input type="hidden" name="plan" value="${ctx.esc(p.id)}">
          <input type="hidden" name="amount" value="${due}"><input type="hidden" name="planVersion" value="${p.version}"><input type="hidden" name="promotion" value="${offer?.id||""}">
          ${chains.some(n=>n.automatic)?`<small>${receiptText()[3]}</small>`:""}<select required name="chain"><option value="">${pt[15]}</option>${chains.map(n=>`<option value="${n.chain}">${n.automatic?"TESTNET · "+ctx.esc(n.network):n.chain} · USDT</option>`).join("")}</select>
          <button class="btn">${pt[16]} ${(due/100).toFixed(2)} USDT</button><span role="alert"></span></form>`:""}
        <button class="btn wide" data-action="${disabled?"interest":"checkout"}" data-plan="${ctx.esc(p.id)}" data-promotion="${offer?.id||""}" data-amount="${due}" data-title="${t[9]}" data-summary="${beta?t[10]:t[20]}" ${ctx.STATIC?"disabled":""}>${disabled?t[8]:t[23]}</button>
      </article>`;
    }).join("");
    return `<section class="shop-panel" translate="no"><div class="toolbar">${tabs}</div>
      <h1>${t[Number(pack)]}</h1>
      ${state?`<p>${t[13]} · ${state.balance} ${t[2]} ${active?" · "+t[14]+" "+ctx.date(sub.expires):""}</p>`:""}
      <p class="subtitle">${t[pack?6:5]} ${rule?rule.cost+" "+t[2]+" / s":""}</p>
      ${ctx.STATIC?"":paymentPanel(pay,beta)}
      <div class="notice">${chains.length?pt[7]:beta?pt[13]:disabled?t[19]:t[24]}</div>
      ${state?`<form id="claim-promo" class="toolbar"><input aria-label="${promo[0]}" placeholder="${promo[0]}" name="code" required maxlength="32"><button class="btn secondary" type="submit">${promo[1]}</button><span role="alert"></span></form>`:""}
      <div class="plans">${cards||t[15]}</div></section>
      ${beta?`<section class="panel section"><h2 translate="no">${t[18]}</h2>${state?ctx.betaForm():`<div class="toolbar"><a class="btn" href="#register/beta">Create your account</a><a class="btn secondary" href="#login/beta">Log in</a></div>`}</section>`:""}`;
  }

  function orderTable(orders, admin = false) {
    return orders.length
      ? `<div class="table-wrap"><table><thead><tr><th>Order</th>${admin ? "<th>Customer</th>" : ""}<th>Plan</th><th>Total</th><th>Status</th><th>Action</th></tr></thead><tbody>${orders.map((o) => `<tr><td>${ctx.esc(o.id.slice(0, 10))}<br><span class="muted">${ctx.date(o.created)}</span></td>${admin ? `<td><span translate="no">${ctx.esc(o.email)}</span></td>` : ""}<td>${ctx.esc(o.plan)}</td><td>${ctx.money(o.amount, o.currency)}</td><td><span class="status ${ctx.esc(o.status)}">${ctx.esc(o.status)}</span></td><td>${o.status === "pending" ? `<button class="btn secondary small" data-action="${admin ? "settle-order" : "cancel-order"}" data-id="${ctx.esc(o.id)}">${admin ? "Confirm settlement" : "Cancel"}</button>` : "—"}</td></tr>`).join("")}</tbody></table></div>`
      : '<p class="muted">No orders yet.</p>';
  }
  async function wallet() {
    const [wallet, orders, account] = await Promise.all([
      ctx.api("/api/wallet"),
      ctx.api("/api/orders"),
      ctx.api("/api/me"),
    ]);
    return `<h1>Tokens & orders</h1><div class="grid-two"><div class="panel"><span class="muted">Available tokens</span><div class="price">${wallet.available ?? wallet.balance}</div><p><span>Reserved tokens</span>: ${wallet.held || 0}</p><p class="muted">Text chat uses your free trial or membership, not your token balance.</p><a href="#tokens" class="btn">Token store</a></div><div class="panel"><h2>Membership</h2><p>${account.subscription ? `${ctx.esc(account.subscription.plan)} · ${ctx.esc(account.subscription.status)}<br>Access until ${ctx.date(account.subscription.expires)}` : "No active membership"}</p>${account.subscription ? '<button class="btn secondary" data-action="cancel-subscription">Disable renewal</button>' : '<p class="muted">Pending orders do not activate membership.</p>'}</div></div><section class="section panel"><h2>Orders</h2>${orderTable(orders.orders)}</section><section class="section panel"><h2>Token history</h2>${wallet.ledger.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Change</th><th>Reason</th></tr></thead><tbody>${wallet.ledger.map((l) => `<tr><td>${ctx.date(l.created)}</td><td>${l.delta > 0 ? "+" : ""}${l.delta}</td><td>${l.reason === "Subscription allocation" ? "Subscription allocation" : `<span translate="no">${ctx.esc(l.reason)}</span>`}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No token transactions.</p>'}</section>`;
  }
  function recovery(token) {
    return `<div class="auth panel"><h1>${token ? "Set a new password" : "Reset your password"}</h1><p class="muted">${token ? "Reset links expire after 15 minutes and can only be used once." : "Enter your account email to request a reset link."}</p><form id="recovery-form" class="stack" data-token="${ctx.esc(token || "")}">${token ? '<label class="form-field">New password<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>' : '<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label>'}<p class="form-error" role="alert"></p><button class="btn">${token ? "Reset password" : "Send reset link"}</button></form><p style="margin-top:20px"><a class="pink" href="#login">Back to login</a></p></div>`;
  }
  async function moderationPage() {
    const d = await ctx.api("/api/me/moderation");
    return `<h1>Reports and appeals</h1><p>Latest 100 reports and content decisions affecting your account. One appeal per person per report.</p>${d.reports.length ? d.reports.map((r) => `<section class="panel section"><p>${ctx.esc(r.target_type)} · <span translate="no">${ctx.esc(r.target_id.slice(0, 12))}</span> · ${ctx.date(r.created)} · <span>${r.status === "open" ? "Awaiting review" : ctx.esc(r.status)}</span></p>${r.reason ? `<p translate="no">${ctx.esc(r.reason)}</p>` : ""}<p translate="no">${ctx.esc(r.resolution || "")}</p>${r.action && r.action !== "none" ? `<p>Content action: <span>${ctx.esc(r.action)}</span> · <span>${r.active ? "active" : "Withdrawn"}</span></p>` : ""}${r.appeal ? `<h3>Your appeal</h3><p translate="no">${ctx.esc(r.appeal.reason)}</p><p>${r.appeal.status === "pending" ? "Awaiting appeal review" : ctx.esc(r.appeal.status)}</p><p translate="no">${ctx.esc(r.appeal.resolution)}</p>` : r.status !== "open" ? `<button class="btn secondary" data-action="appeal-report" data-id="${ctx.esc(r.id)}">Submit appeal</button>` : "<p>Waiting for review</p>"}</section>`).join("") : "<p>No records found</p>"}`;
  }
  async function settings() {
    ctx.ageUI ||= window.createAgeAccessUI({
      api: ctx.api,
      esc: ctx.esc,
      refresh: async () => {
        await ctx.refresh();
        await ctx.render();
      },
      toast: ctx.toast,
    });
    const agePanel = ctx.STATIC ? "" : await ctx.ageUI.member();
    const spending = ctx.STATIC ? null : await ctx.api("/api/me/settings");
    const memoryData = ctx.STATIC ? null : await ctx.api("/api/me/memory");
    return `<h1>Account settings</h1>${agePanel}<p><a class="btn secondary" href="#moderation">Reports and appeals</a></p>${spending ? ctx.spendingPanel(spending) : ""}${memoryData ? ctx.memoryPanel(memoryData) : ""}<div class="grid-two"><form id="profile-form" class="panel stack"><h2>Profile</h2><label class="form-field">Name<input name="name" maxlength="60" value="${ctx.esc(ctx.me.name)}" required></label><label class="form-field">Email<input value="${ctx.esc(ctx.me.email)}" disabled></label><p class="form-error" role="alert"></p><button class="btn">Save changes</button></form><form id="password-form" class="panel stack"><h2>Security</h2><label class="form-field">Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label class="form-field">New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="form-error" role="alert"></p><button class="btn secondary">Change password</button></form></div><section class="section panel"><h2>Your data</h2><p class="muted">Export your profile, characters, conversations, messages and billing records.</p><div class="row"><button class="btn secondary" data-action="export">Export my data</button><button class="btn danger" data-action="logout">Log out</button>${ctx.STATIC ? "" : '<button class="btn danger" data-action="delete-account">Delete account</button>'}</div></section>`;
  }
  return { auth, create, tokenStore, premium, orderTable, wallet, recovery, moderationPage, settings };
};
