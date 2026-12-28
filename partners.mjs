import { partnerLedger } from "./partner-ledger.mjs";
export function createPartners(deps) {
  const {
    db,
    run,
    one,
    all,
    transaction,
    id,
    now,
    hash,
    fail,
    email,
    password,
    passwordHash,
    passwordValid,
    production,
    limit,
    text,
    audit,
    ORIGIN,
    clientIP,
    json,
    verifyMutation,
  } = deps;
  const ledger = partnerLedger(deps);
  db.exec(`
 CREATE TABLE IF NOT EXISTS partner_sessions(token TEXT PRIMARY KEY,code TEXT REFERENCES partners(code),csrf TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS partner_touch(visitor TEXT PRIMARY KEY,code TEXT REFERENCES partners(code),channel TEXT,expires INTEGER);
 CREATE INDEX IF NOT EXISTS partner_touch_exp ON partner_touch(expires);
 CREATE TABLE IF NOT EXISTS partner_traffic(day TEXT,code TEXT,channel TEXT,n INTEGER DEFAULT 0,PRIMARY KEY(day,code,channel));
 `);
  const cleanup = () => {
    run("DELETE FROM partner_touch WHERE expires<=?", Date.now());
    run("DELETE FROM partner_sessions WHERE expires<=?", Date.now());
  };
  const cookie = (key, value, ttl, path = "/") =>
    key +
    "=" +
    value +
    "; Path=" +
    path +
    "; HttpOnly; SameSite=Lax; Max-Age=" +
    ttl +
    (production ? "; Secure" : "");
  const read = (req, key) =>
    req.headers.cookie
      ?.split(/;\s*/)
      .find((v) => v.startsWith(key + "="))
      ?.slice(key.length + 1) || "";
  function touch(visitor, code, channel) {
    if (!/^[a-f0-9]{32}$/.test(code) || !one("SELECT 1 FROM partners WHERE code=? AND active=1", code))
      return false;
    const t = Date.now();
    const added = run(
      "INSERT INTO partner_touch VALUES(?,?,?,?) ON CONFLICT(visitor) DO UPDATE SET code=excluded.code,channel=excluded.channel,expires=excluded.expires WHERE partner_touch.expires<=?",
      visitor,
      code,
      channel,
      t + 2592000000,
      t,
    );
    if (added.changes)
      run(
        "INSERT INTO partner_traffic VALUES(?,?,?,1) ON CONFLICT DO UPDATE SET n=n+1",
        now().slice(0, 10),
        code,
        channel,
      );
    return !!added.changes;
  }
  function redirect(req, res, code) {
    const existing = read(req, "am08_ref");
    const token = /^[a-f0-9]{32}$/.test(existing) ? existing : id();
    if (touch(hash("web:" + token), code, "web"))
      res.setHeader("Set-Cookie", cookie("am08_ref", token, 2592000));
    res.writeHead(302, {
      Location: "/#home",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    });
    res.end();
  }
  function bind(uid, visitor) {
    const ref = one(
      "SELECT t.code,t.channel FROM partner_touch t JOIN partners p ON t.code=p.code JOIN users u ON u.id=? WHERE visitor=? AND expires>? AND p.active=1 AND p.email<>u.email AND u.role=?",
      uid,
      visitor,
      Date.now(),
      "user",
    );
    run("DELETE FROM partner_touch WHERE visitor=?", visitor);
    if (ref) run("INSERT OR IGNORE INTO partner_refs VALUES(?,?,?,?)", uid, ref.code, ref.channel, now());
  }
  function telegramTouch(tid, start, channel) {
    if (
      typeof start !== "string" ||
      !/^p_[a-f0-9]{32}$/.test(start) ||
      one("SELECT 1 FROM telegram_users WHERE tid=?", String(tid))
    )
      return;
    touch(hash("tg:" + tid), start.slice(2), channel);
  }
  function summary(code) {
    const p = one("SELECT code,name,bps,active FROM partners WHERE code=?", code);
    if (!p) fail(404, "代理不存在");
    const channels = ["web", "telegram", "mini"].map((channel) => ({
      channel,
      visits: one(
        "SELECT coalesce(sum(n),0) n FROM partner_traffic WHERE code=? AND channel=?",
        code,
        channel,
      ).n,
      signups: one("SELECT count(*) n FROM partner_refs WHERE code=? AND channel=?", code, channel).n,
    }));
    const bot = process.env.TELEGRAM_BOT_USERNAME || "am08dotone_bot";
    return {
      partner: p,
      channels,
      balances: ledger.balances(code),
      links: [
        ORIGIN + "/r/" + code,
        "https://t.me/" + bot + "?start=p_" + code,
        "https://t.me/" + bot + "?startapp=p_" + code,
      ],
      entries: all(
        "SELECT kind,channel,currency,gross,bps,amount,created,available FROM partner_entries WHERE code=? ORDER BY rowid DESC LIMIT 100",
        code,
      ),
      requests: all("SELECT * FROM partner_requests WHERE code=? ORDER BY rowid DESC LIMIT 100", code),
    };
  }
  async function portal(req, res, route, body) {
    const token = hash(read(req, "partner_sid"));
    const session = one(
      "SELECT s.* FROM partner_sessions s JOIN partners p ON p.code=s.code WHERE token=? AND expires>? AND p.active=1",
      token,
      Date.now(),
    );
    if (req.method === "GET" && route === "/api/partner/me")
      return json(res, 200, session ? { csrf: session.csrf, ...summary(session.code) } : { partner: null });
    if (req.method !== "POST") fail(405, "Method not allowed");
    verifyMutation(req, session);
    if (route === "/api/partner/login") {
      const addr = email(body.email);
      limit("partner-ip:" + clientIP(req), 40);
      limit("partner:" + hash(addr), 10);
      const p = one("SELECT * FROM partners WHERE email=? AND active=1", addr);
      if (!p || !(await passwordValid(password(body.password), p.digest))) fail(401, "账号或密码错误");
      const key = id() + id(),
        csrf = id();
      transaction(() => {
        if (!one("SELECT 1 FROM partners WHERE code=? AND active=1 AND digest=?", p.code, p.digest))
          fail(409, "请重试");
        run("DELETE FROM partner_sessions WHERE token=?", token);
        run("INSERT INTO partner_sessions VALUES(?,?,?,?)", hash(key), p.code, csrf, Date.now() + 43200000);
        audit(null, "partner.login", p.code);
      });
      res.setHeader("Set-Cookie", cookie("partner_sid", key, 43200, "/api/partner"));
      return json(res, 200, { ok: true });
    }
    if (!session) fail(401, "请登录");
    if (route === "/api/partner/logout") {
      run("DELETE FROM partner_sessions WHERE token=?", token);
      res.setHeader("Set-Cookie", cookie("partner_sid", "", 0, "/api/partner"));
      return json(res, 200, { ok: true });
    }
    if (route === "/api/partner/request")
      return json(res, 201, ledger.request(session.code, body.currency, body.amount));
    if (route === "/api/partner/password") {
      const p = one("SELECT digest FROM partners WHERE code=?", session.code);
      if (!(await passwordValid(password(body.current), p.digest))) fail(403, "原密码不正确");
      const digest = await passwordHash(password(body.password));
      transaction(() => {
        if (
          !run("UPDATE partners SET digest=? WHERE code=? AND digest=?", digest, session.code, p.digest)
            .changes
        )
          fail(409, "请重新登录");
        run("DELETE FROM partner_sessions WHERE code=?", session.code);
        audit(null, "partner.password", session.code);
      });
      return json(res, 200, { ok: true });
    }
    fail(404, "Not found");
  }
  async function admin(user, method, url, body) {
    if (method === "GET") {
      const code = url.searchParams.get("code");
      if (code) return summary(code);
      return {
        partners: all(
          "SELECT code,name,email,bps,active,created,(SELECT count(*) FROM partner_refs r WHERE r.code=p.code) signups FROM partners p ORDER BY created DESC",
        ),
        requests: all(
          "SELECT r.*,p.name FROM partner_requests r JOIN partners p ON r.code=p.code ORDER BY (status IN ('pending','approved')) DESC,r.rowid DESC LIMIT 500",
        ),
      };
    }
    const action = body.action;
    if (["approved", "rejected", "settled"].includes(action)) return ledger.review(user.id, body);
    if (user.staffRole !== "superadmin") fail(403, "仅超级管理员可修改代理");
    if (!["create", "update", "reset"].includes(action)) fail(400, "操作无效");
    const digest = action === "update" ? null : await passwordHash(password(body.password));
    return transaction(() => {
      const code = action === "create" ? id() : text(body.code, 32);
      const bps = body.bps;
      if (action !== "reset" && (!Number.isInteger(bps) || bps < 0 || bps > 10000)) fail(400, "佣金比例无效");
      if (action === "create") {
        const addr = email(body.email);
        if (one("SELECT 1 FROM partners WHERE email=?", addr)) fail(409, "邮箱已存在");
        run(
          "INSERT INTO partners(code,name,email,digest,bps,created) VALUES(?,?,?,?,?,?)",
          code,
          text(body.name, 60),
          addr,
          digest,
          bps,
          now(),
        );
      } else {
        if (!one("SELECT 1 FROM partners WHERE code=?", code)) fail(404, "代理不存在");
        if (action === "reset") run("UPDATE partners SET digest=? WHERE code=?", digest, code);
        else {
          if (typeof body.active !== "boolean") fail(400, "状态无效");
          run("UPDATE partners SET active=?,bps=? WHERE code=?", Number(body.active), bps, code);
        }
        if (action === "reset" || !body.active) run("DELETE FROM partner_sessions WHERE code=?", code);
      }
      audit(user.id, "partner." + action, code, { bps, active: body.active });
      return { code };
    });
  }
  return {
    admin,
    portal,
    cleanup,
    redirect,
    telegramTouch,
    bindWeb: (uid, req) => bind(uid, hash("web:" + read(req, "am08_ref"))),
    bindTelegram: (uid, tid) => bind(uid, hash("tg:" + tid)),
    earn: ledger.earn,
    reverse: ledger.reverse,
  };
}
