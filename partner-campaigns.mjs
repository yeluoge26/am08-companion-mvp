// A channel label can be reused across several campaigns and platforms.
export function partnerCampaigns({ db, run, all, one, text, fail, now, id, audit, transaction, ORIGIN }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS partner_campaigns(
 id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES partners(code),source TEXT NOT NULL,name TEXT NOT NULL,
 active INTEGER DEFAULT 1,created TEXT NOT NULL,UNIQUE(code,source,name));
 CREATE INDEX IF NOT EXISTS partner_campaign_sales ON partner_sales(campaign);
 CREATE TABLE IF NOT EXISTS partner_costs(
 campaign TEXT REFERENCES partner_campaigns(id),currency TEXT,cost INTEGER,PRIMARY KEY(campaign,currency));
 CREATE TABLE IF NOT EXISTS partner_sources(
 visitor TEXT PRIMARY KEY,campaign TEXT,day TEXT,expires INTEGER);
 CREATE INDEX IF NOT EXISTS sources_expiry ON partner_sources(expires);
 CREATE TABLE IF NOT EXISTS partner_visits(
 code TEXT,day TEXT,campaign TEXT,platform TEXT,n INTEGER,PRIMARY KEY(code,day,campaign,platform));
 CREATE TABLE IF NOT EXISTS partner_acquisition(
 uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,campaign TEXT,day TEXT);
 CREATE TABLE IF NOT EXISTS partner_seen(
 visitor TEXT PRIMARY KEY,expires INTEGER);
 CREATE INDEX IF NOT EXISTS seen_expiry ON partner_seen(expires);
 CREATE INDEX IF NOT EXISTS partner_signups ON partner_refs(code,created);
 CREATE TABLE IF NOT EXISTS partner_flags(
 id TEXT PRIMARY KEY,code TEXT,reason TEXT,created TEXT,reviewed TEXT,note TEXT);
 CREATE INDEX IF NOT EXISTS flag_status ON partner_flags(code,reviewed);
 CREATE INDEX IF NOT EXISTS partner_paid ON orders(user_id,status);
 `);
  function links(code) {
    const bot = process.env.TELEGRAM_BOT_USERNAME || "am08dotone_bot";
    return [
      ORIGIN + "/r/" + code,
      "https://t.me/" + bot + "?start=p_" + code,
      ...(process.env.TELEGRAM_MAIN_APP === "true" ? ["https://t.me/" + bot + "?startapp=p_" + code] : []),
      "https://t.me/" + bot + "?start=m_" + code,
    ];
  }
  function manage(code, b, actor) {
    return transaction(() => {
      if (!one("SELECT 1 FROM partners WHERE code=?", code)) fail(404, "Unknown partner");
      const key = b.key ? text(b.key, 32) : id();
      if (b.key) {
        if (
          typeof b.active !== "boolean" ||
          !run("UPDATE partner_campaigns SET active=? WHERE id=? AND code=?", Number(b.active), key, code)
            .changes
        )
          fail(404, "Unknown campaign");
      } else {
        const source = text(b.source, 40),
          name = text(b.name, 60);
        if (one("SELECT count(*) n FROM partner_campaigns WHERE code=?", code).n >= 200)
          fail(409, "Campaign limit reached");
        if (one("SELECT 1 FROM partner_campaigns WHERE code=? AND source=? AND name=?", code, source, name))
          fail(409, "Duplicate campaign");
        run(
          "INSERT INTO partner_campaigns(id,code,source,name,created) VALUES(?,?,?,?,?)",
          key,
          code,
          source,
          name,
          now(),
        );
      }
      audit(actor, "partner.campaign", key, { code, active: b.active ?? true });
      return { key };
    });
  }
  function cost(code, b) {
    const { currency, amount } = b,
      key = text(b.key, 32);
    if (
      !["USD", "JPY", "KRW", "VND", "CNY", "EUR"].includes(currency) ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > 1e12
    )
      fail(400, "Invalid amount");
    return transaction(() => {
      if (!one("SELECT 1 FROM partner_campaigns WHERE id=? AND code=?", key, code))
        fail(404, "Unknown campaign");
      run("INSERT OR REPLACE INTO partner_costs VALUES(?,?,?)", key, currency, amount);
      audit(null, "partner.cost", key, { code, currency, amount });
      return { ok: true };
    });
  }
  function flag(code, reason) {
    if (!one("SELECT 1 FROM partner_flags WHERE code=? AND reason=? AND reviewed IS NULL", code, reason)) {
      const key = id();
      run("INSERT INTO partner_flags(id,code,reason,created) VALUES(?,?,?,?)", key, code, reason, now());
      audit(null, "partner.flag", key, { code, reason });
    }
  }
  function resolve(actor, b) {
    return transaction(() => {
      const key = text(b.key, 32),
        note = text(b.note, 160);
      if (
        !run("UPDATE partner_flags SET reviewed=?,note=? WHERE id=? AND reviewed IS NULL", now(), note, key)
          .changes
      )
        fail(409, "Flag closed");
      audit(actor, "partner.review", key, { note });
      return { ok: true };
    });
  }
  function visit(visitor, key, platform) {
    if (!/^[a-f0-9]{32}$/.test(key)) return false;
    const campaign = one("SELECT * FROM partner_campaigns WHERE id=?", key);
    const code = campaign?.code || key;
    if (campaign?.active === 0 || !one("SELECT 1 FROM partners WHERE code=? AND active=1", code))
      return false;
    const t = Date.parse(now()),
      expires = t + 30 * 86400000,
      day = now().slice(0, 10);
    if (one("SELECT 1 FROM partner_touch WHERE visitor=? AND expires>?", visitor, t)) return false;
    return transaction(() => {
      run("INSERT OR REPLACE INTO partner_touch VALUES(?,?,?,?)", visitor, code, platform, expires);
      run(
        "INSERT OR REPLACE INTO partner_sources VALUES(?,?,?,?)",
        visitor,
        campaign?.id || "",
        day,
        expires,
      );
      run(
        "INSERT INTO partner_visits VALUES(?,?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1",
        code,
        day,
        campaign?.id || "",
        platform,
      );
      run("INSERT INTO partner_traffic VALUES(?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1", day, code, platform);
      return true;
    });
  }
  // Called in the same transaction as account creation.
  function bind(uid, visitor) {
    const t = Date.parse(now());
    const ref = one(
      `SELECT t.code,t.channel,s.day,s.campaign,u.email FROM partner_touch t
 JOIN partners p ON t.code=p.code JOIN users u ON u.id=? LEFT JOIN partner_sources s ON s.visitor=t.visitor
 WHERE t.visitor=? AND t.expires>? AND p.active=1 AND u.role='user'`,
      uid,
      visitor,
      t,
    );
    run("DELETE FROM partner_touch WHERE visitor=?", visitor);
    run("DELETE FROM partner_sources WHERE visitor=?", visitor);
    if (!ref) return;
    if (one("SELECT 1 FROM partners WHERE email=?", ref.email)) {
      flag(ref.code, "self");
      return;
    }
    if (one("SELECT 1 FROM partner_seen WHERE visitor=? AND expires>?", visitor, t)) {
      flag(ref.code, "repeat");
      return;
    }
    run("INSERT OR REPLACE INTO partner_seen VALUES(?,?)", visitor, t + 2592000000);
    if (!run("INSERT OR IGNORE INTO partner_refs VALUES(?,?,?,?)", uid, ref.code, ref.channel, now()).changes)
      return;
    run("INSERT INTO partner_acquisition VALUES(?,?,?)", uid, ref.campaign || "", ref.day || null);
    if (
      one(
        "SELECT count(*) n FROM partner_refs WHERE code=? AND created>=?",
        ref.code,
        new Date(t - 3600000).toISOString(),
      ).n >= 10
    )
      flag(ref.code, "burst");
  }
  function report(code) {
    const today = now().slice(0, 10);
    const list = all("SELECT * FROM partner_campaigns WHERE code=? ORDER BY created DESC", code).map((c) => ({
      ...c,
      links: links(c.id),
    }));
    const rows = all(
      `WITH cohorts AS (
 SELECT r.uid,r.channel platform,substr(r.created,1,10) signup,a.campaign,a.day,
 EXISTS(SELECT 1 FROM orders o WHERE o.user_id=r.uid AND o.status='paid') paid
 FROM partner_refs r JOIN partner_acquisition a USING(uid) WHERE r.code=? AND a.day IS NOT NULL),
 registrations AS (SELECT day,campaign,platform,count(*) signups,sum(paid) paid,
 ${[1, 7, 30].map((d) => "sum(date(signup,'+" + d + " days')<?) eligible" + d + ",sum(date(signup,'+" + d + " days')<? AND EXISTS(SELECT 1 FROM user_activity_days u WHERE u.user_id=c.uid AND u.day=date(signup,'+" + d + " days'))) d" + d).join(",")}
 FROM cohorts c GROUP BY day,campaign,platform)
 SELECT * FROM partner_visits LEFT JOIN registrations USING(day,campaign,platform)
 WHERE code=? ORDER BY day DESC`,
      code,
      ...Array(6).fill(today),
      code,
    );
    const returns = all(
      `SELECT c.id,c.source,c.name,x.currency,x.cost,coalesce(sum(e.amount),0) earned
 FROM partner_campaigns c JOIN partner_costs x ON c.id=x.campaign
 LEFT JOIN partner_sales s ON s.campaign=c.id
 LEFT JOIN partner_entries e ON e.order_id=s.order_id AND e.currency=x.currency AND e.code=c.code
 WHERE c.code=? AND x.cost>0 GROUP BY c.id,x.currency`,
      code,
    );
    return {
      list,
      rows,
      today,
      returns,
      hold: !!one("SELECT 1 FROM partner_flags WHERE code=? AND reason='burst' AND reviewed IS NULL", code),
    };
  }
  function clean() {
    for (const name of ["partner_sources", "partner_seen"])
      run("DELETE FROM " + name + " WHERE expires<=?", Date.now());
  }
  return { cost, visit, bind, links, report, manage, resolve, clean };
}
