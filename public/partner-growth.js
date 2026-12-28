window.mountPartnerGrowth = (el, d, { campaign, statement, cost }) => {
  const { table, money, esc } = PartnerView;
  const copy = {
    zh: "渠道与活动|渠道名称|活动名称|新建活动|默认推广|暂停|恢复|下载二维码|转化与留存|全部活动|首次访问|注册|付费人数|注册率|付费率|按首次访问日统计，付费率以注册人数为分母。留存按注册后指定日期的活跃人数计算，仅计已结束的 UTC 日。历史无来源记录不计入。|佣金对账|期初|计佣|冲正|已结算|期末|导出 CSV|本月余额含冻结及申请中款项，导出明细以最小货币单位计。|直属下级|待风控复核，结算暂停|全部渠道|已暂停|复制链接|已复制|全部|累计净佣金|活动累计成本|保存|代理 ROI",
    en: "Channels & campaigns|Source|Campaign|Create|Default|Pause|Resume|Download QR|Conversion & retention|All campaigns|Visits|Signups|Payers|Signup rate|Paid rate|First visit cohorts. Payers per signup. Retention uses exact complete UTC days after signup. Legacy unattributed data excluded.|Reconciliation|Opening|Earned|Reversed|Settled|Closing|Export CSV|Includes holds and requests. CSV amounts use minor units.|Direct partners|Settlement under review|All sources|Paused|Copy link|Copied|All|Net commissions|Total campaign cost|Save|ROI",
    ja: "チャネル・キャンペーン|流入元|施策名|作成|標準|停止|再開|QR保存|転換と継続|全施策|訪問|登録|課金者|登録率|課金率|初回訪問日別。課金率は登録者ベース。継続率は登録後の完了したUTC日で集計。旧データを除く。|報酬照合|期首|報酬|取消|精算済|期末|CSV出力|保留中を含む。CSVは最小通貨単位。|直属代理店|精算審査中|全流入元|停止中|リンクをコピー|コピー済み|すべて|純報酬|累計費用|保存|ROI",
    ko: "채널 및 캠페인|채널|캠페인|생성|기본|중지|재개|QR 저장|전환 및 유지율|전체 캠페인|방문|가입|결제자|가입률|결제율|첫 방문일 기준. 결제율은 가입자 기준이며 유지율은 가입 후 완료된 UTC 날짜로 계산합니다. 이전 데이터 제외.|수수료 대사|기초|수익|취소|정산|기말|CSV 내보내기|보류 금액 포함. CSV는 최소 통화 단위입니다.|직속 파트너|정산 검토 중|모든 채널|중지됨|링크 복사|복사됨|전체|순수수료|누적 비용|저장|ROI",
    vi: "Kênh và chiến dịch|Nguồn|Tên chiến dịch|Tạo mới|Mặc định|Tạm dừng|Tiếp tục|Tải QR|Chuyển đổi và giữ chân|Mọi chiến dịch|Lượt đầu|Đăng ký|Đã trả phí|Tỷ lệ đăng ký|Tỷ lệ trả phí|Theo ngày truy cập đầu. Tỷ lệ trả phí trên số đăng ký. Chỉ tính các ngày UTC đã kết thúc sau khi đăng ký. Loại trừ dữ liệu cũ.|Đối soát|Đầu kỳ|Hoa hồng|Hoàn|Đã quyết toán|Cuối kỳ|Xuất CSV|Gồm khoản giữ và yêu cầu. CSV theo đơn vị tiền nhỏ nhất.|Đối tác trực tiếp|Tạm dừng quyết toán|Mọi nguồn|Tạm dừng|Sao chép|Đã sao chép|Tất cả|Hoa hồng ròng|Tổng chi phí|Lưu|ROI",
  };
  const t = (copy[document.documentElement.lang.slice(0, 2)] || copy.en).split("|");
  const { list, rows, today, hold } = d.marketing;
  const $ = (s) => el.querySelector(s);
  const platforms = { web: "Web", telegram: "Telegram Bot", mini: "Mini App" };
  const options = list
    .map(
      (x) =>
        `<option value="${x.id}">${esc(x.source)} · ${esc(x.name)}${x.active ? "" : " — " + t[27]}</option>`,
    )
    .join("");
  el.innerHTML = `<section class="panel stack"><h2>${t[0]}</h2>
 ${campaign ? `<form class="growth-fields"><input name="source" aria-label="${t[1]}" placeholder="${t[1]}" required maxlength="40"><input name="name" aria-label="${t[2]}" placeholder="${t[2]}" required maxlength="60"><button class="btn">${t[3]}</button></form>` : ""}
 <div class="growth-fields"><select class="links" aria-label="${t[2]}"><option value="">${t[4]}</option>${options}</select><button type="button" class="toggle btn secondary" hidden></button></div>
 <div class="qr-links"></div>
 ${cost ? `<form class="growth-fields spend" hidden><select name="currency" aria-label="Currency">${["USD", "JPY", "KRW", "VND", "CNY", "EUR"].map((c) => "<option>" + c + "</option>").join("")}</select><input required name="amount" type="number" min="0" placeholder="${t[32]}" aria-label="${t[32]}"><button class="btn secondary">${t[33]}</button></form>` : ""}
 ${
   d.marketing.returns.length
     ? table(
         [t[2], t[32], t[31], t[34]],
         d.marketing.returns.map((r) => [
           esc(r.source) + " · " + esc(r.name),
           money(r.cost, r.currency),
           money(r.earned, r.currency),
           ((r.earned / r.cost - 1) * 100).toFixed(1) + "%",
         ]),
       )
     : ""
 }<p role="status"></p></section>
 <section class="panel stack"><h2>${t[8]}</h2>
 <div class="growth-fields"><select class="source" aria-label="${t[1]}"><option value="">${t[26]}</option>${[...new Set(list.map((x) => x.source))].map((x) => "<option>" + esc(x) + "</option>").join("")}</select>
 <select class="filter" aria-label="${t[9]}"><option value="*">${t[9]}</option><option value="">${t[4]}</option>${options}</select>
 <input type="date" aria-label="From UTC" class="from" max="${today}"><input type="date" aria-label="To UTC" class="to" value="${today}" max="${today}"></div>
 <div class="funnel"></div><small class="muted">${t[15]}</small></section>
 <section class="panel stack"><h2>${t[16]}</h2>${hold ? '<p class="form-error">' + t[25] + "</p>" : ""}
 <div class="growth-fields"><input class="month" type="month" aria-label="UTC" value="${d.statement.month}" max="${d.statement.month}"><button type="button" class="btn secondary csv">${t[22]}</button></div>
 <div class="totals"></div><small>${t[23]}</small></section>
 ${d.team.length ? `<section class="panel stack"><h2>${t[24]}</h2>${d.team.map((x) => "<p>" + esc(x.name) + " · " + x.bps / 100 + "% " + (x.active ? "" : t[27]) + "</p>").join("")}</section>` : ""}`;
  const selected = () => list.find((x) => x.id === $(".links").value);
  function draw() {
    const active = selected();
    if (cost) {
      $(".spend").hidden = !active;
      fillCost();
    }
    const toggle = $(".toggle");
    toggle.hidden = !active || !campaign;
    toggle.textContent = active?.active ? t[5] : t[6];
    const area = $(".qr-links");
    area.replaceChildren();
    if (active && !active.active) {
      area.textContent = t[27];
      return;
    }
    for (const [i, url] of (active || d).links.entries()) {
      const div = document.createElement("div");
      const title = i === 3 ? PartnerView.backupLabel() : Object.values(platforms)[i];
      div.innerHTML = `<strong>${title}</strong><canvas width="320" height="320" aria-label="${title} QR"></canvas><button class="btn secondary small" type="button">${t[28]}</button><a download="AM08-${Object.keys(platforms)[i] || "mini-backup"}.png">${t[7]}</a>`;
      const canvas = div.querySelector("canvas"),
        ctx = canvas.getContext("2d");
      const qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      const n = qr.getModuleCount(),
        size = Math.floor(320 / (n + 8)),
        pad = Math.floor((320 - n * size) / 2);
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 320, 320);
      ctx.fillStyle = "black";
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          if (qr.isDark(y, x)) ctx.fillRect(pad + x * size, pad + y * size, size, size);
      div.querySelector("a").href = canvas.toDataURL();
      div.querySelector("button").onclick = async (e) => {
        try {
          await navigator.clipboard.writeText(url);
          e.target.textContent = t[29];
        } catch {
          window.prompt(title, url);
        }
      };
      area.append(div);
    }
  }
  function funnel() {
    const src = $(".source").value,
      key = $(".filter").value,
      from = $(".from").value,
      to = $(".to").value;
    const ids = new Set(list.filter((c) => c.source === src).map((c) => c.id));
    const matches = rows.filter(
      (r) =>
        (!from || r.day >= from) &&
        (!to || r.day <= to) &&
        (!src || ids.has(r.campaign)) &&
        (key === "*" || r.campaign === key),
    );
    const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "—");
    $(".funnel").innerHTML = table(
      ["", ...t.slice(10, 15), "D1", "D7", "D30"],
      Object.entries({ ...platforms, total: t[30] }).map(([k, label]) => {
        const seg = matches.filter((r) => k === "total" || r.platform === k);
        const sum = (field) => seg.reduce((v, r) => v + (r[field] || 0), 0);
        const n = sum("n"),
          s = sum("signups"),
          p = sum("paid");
        return [
          label,
          n,
          s,
          p,
          pct(s, n),
          pct(p, s),
          ...[1, 7, 30].map((i) => pct(sum("d" + i), sum("eligible" + i))),
        ];
      }),
    );
  }
  for (const field of [".source", ".filter", ".from", ".to"])
    $(field).onchange = () => {
      if (field === ".source") $(".filter").value = "*";
      if (field === ".filter") $(".source").value = "";
      funnel();
    };
  $(".links").onchange = draw;
  const err = (e) => ($("[role=status]").textContent = e.message);
  const digits = (c) => (["JPY", "KRW", "VND"].includes(c) ? 1 : 100);
  function fillCost() {
    const f = $(".spend"),
      cc = f.elements.currency.value;
    const item = d.marketing.returns.find((r) => r.id === selected()?.id && r.currency === cc);
    f.elements.amount.step = 1 / digits(cc);
    f.elements.amount.value = item ? item.cost / digits(cc) : "";
  }
  if (cost) {
    $(".spend").elements.currency.onchange = fillCost;
    $(".spend").onsubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const f = e.target.elements,
        currency = f.currency.value;
      cost({
        key: selected().id,
        currency,
        amount: Math.round(Number(f.amount.value) * digits(currency)),
      }).catch(err);
    };
  }
  if (campaign) {
    $("form").onsubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
      campaign(Object.fromEntries(new FormData(e.target))).catch(err);
    };
    $(".toggle").onclick = () => campaign({ key: selected().id, active: !selected().active }).catch(err);
  }
  let bill = d.statement;
  function totals() {
    $(".totals").innerHTML = table(
      t.slice(17, 22),
      bill.rows.map((r) =>
        ["opening", "earned", "refunds", "settled", "closing"].map((k) => money(r[k], r.currency)),
      ),
    );
    $(".csv").disabled = false;
  }
  $(".month").onchange = async (e) => {
    const month = e.target.value;
    $(".csv").disabled = true;
    $(".totals").textContent = "";
    try {
      const result = await statement(month);
      if ($(".month").value === month) {
        bill = result;
        totals();
      }
    } catch (ex) {
      $(".totals").textContent = ex.message;
    }
  };
  $(".csv").onclick = () => {
    const cols = [
      "created",
      "kind",
      "ref",
      "currency",
      "amount",
      "gross",
      "bps",
      "depth",
      "channel",
      "campaign",
    ];
    const csv = [cols, ...bill.lines.map((r) => cols.map((k) => r[k] ?? ""))]
      .map((row) => row.join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.download = "AM08-" + bill.month + ".csv";
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  draw();
  funnel();
  totals();
};
