// Bindings are immutable once an agent has taken an order. Rates affect future orders only.
export function partnerNetwork({ db, one, all, run, fail, now, hash }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS partner_tree(child TEXT PRIMARY KEY REFERENCES partners(code),parent TEXT NOT NULL REFERENCES partners(code));
 CREATE INDEX IF NOT EXISTS partner_children ON partner_tree(parent);
 CREATE TABLE IF NOT EXISTS partner_shares(
 order_id TEXT,kind TEXT,code TEXT,channel TEXT,currency TEXT,gross INTEGER,bps INTEGER,amount INTEGER,
 created TEXT,available TEXT,depth INTEGER,PRIMARY KEY(order_id,kind,code));
 CREATE INDEX IF NOT EXISTS partner_shares_code ON partner_shares(code,currency,available);
 CREATE TABLE IF NOT EXISTS partner_sales(order_id TEXT PRIMARY KEY,code TEXT,campaign TEXT);
 CREATE VIEW IF NOT EXISTS partner_book AS SELECT *,0 depth FROM partner_entries UNION ALL SELECT * FROM partner_shares;
 CREATE TABLE IF NOT EXISTS partner_flags(id TEXT PRIMARY KEY,code TEXT,reason TEXT,created TEXT,reviewed TEXT,note TEXT);
 CREATE TABLE IF NOT EXISTS partner_acquisition(uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,campaign TEXT,day TEXT);
 `);
  function path(code) {
    const chain = [];
    while (code) {
      if (chain.length >= 3 || chain.some((p) => p.code === code)) fail(409, "最多三级且不可循环");
      const p = one(
        "SELECT p.code,p.bps,p.active,t.parent FROM partners p LEFT JOIN partner_tree t ON p.code=t.child WHERE p.code=?",
        code,
      );
      if (!p) fail(400, "上级不存在");
      chain.push(p);
      code = p.parent;
    }
    return chain;
  }
  function assign(code, parent) {
    if (parent !== undefined) {
      if (typeof parent !== "string" || (parent !== "" && !/^[a-f0-9]{32}$/.test(parent)))
        fail(400, "Invalid parent");
      const old = one("SELECT parent FROM partner_tree WHERE child=?", code)?.parent || "";
      if (old !== parent) {
        if (
          one("SELECT 1 FROM partner_tree WHERE parent=?", code) ||
          one("SELECT 1 FROM partner_refs WHERE code=?", code) ||
          one("SELECT 1 FROM partner_sales WHERE code=?", code)
        )
          fail(409, "已有下级或已推广，不能调整上级");
        run("DELETE FROM partner_tree WHERE child=?", code);
        if (parent && !one("SELECT 1 FROM partners WHERE code=? AND active=1", parent))
          fail(400, "上级不存在或已停用");
        if (parent) run("INSERT INTO partner_tree VALUES(?,?)", code, parent);
      }
    }
    const chain = path(code);
    if (
      chain[1]?.bps < chain[0].bps ||
      one(
        "SELECT 1 FROM partner_tree t JOIN partners p ON p.code=t.child WHERE parent=? AND bps>?",
        code,
        chain[0].bps,
      )
    )
      fail(409, "上级佣金比例不得低于下级");
  }
  function earn(order) {
    if (
      order.amount <= 0 ||
      one("SELECT 1 FROM partner_entries WHERE order_id=?", order.id) ||
      one("SELECT 1 FROM partner_sales WHERE order_id=?", order.id)
    )
      return;
    const r = one(
      "SELECT r.code,r.channel,a.campaign FROM partner_refs r LEFT JOIN partner_acquisition a USING(uid) WHERE r.uid=?",
      order.user_id,
    );
    if (!r) return;
    const at = now(),
      available = new Date(Date.parse(at) + 7 * 86400000).toISOString();
    const chain = path(r.code);
    run("INSERT INTO partner_sales VALUES(?,?,?)", order.id, r.code, r.campaign || "");
    for (const [depth, p] of chain.entries()) {
      if (!p.active) break;
      const bps = p.bps - (chain[depth - 1]?.bps || 0);
      const amount = Number((BigInt(order.amount) * BigInt(bps)) / 10000n);
      if (amount <= 0) continue;
      const values = [
        order.id,
        "earn",
        p.code,
        r.channel,
        order.currency,
        order.amount,
        bps,
        amount,
        at,
        available,
      ];
      if (depth) run("INSERT INTO partner_shares VALUES(?,?,?,?,?,?,?,?,?,?,?)", ...values, depth);
      else run("INSERT INTO partner_entries VALUES(?,?,?,?,?,?,?,?,?,?)", ...values);
    }
  }
  function check(code) {
    if (one("SELECT 1 FROM partner_flags WHERE code=? AND reason='burst' AND reviewed IS NULL", code))
      fail(409, "异常注册待审核");
  }
  function statement(code, month) {
    if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(400, "Invalid month");
    const start = month + "-01",
      end = one("SELECT date(?,'+1 month') d", start).d;
    const rows = all(
      `WITH movements AS (
 SELECT currency,created,amount,kind FROM partner_book WHERE code=? AND created<?
 UNION ALL SELECT currency,updated,-amount,'settled' FROM partner_requests WHERE code=? AND status='settled' AND updated<?)
 SELECT currency,sum(CASE WHEN created<? THEN amount ELSE 0 END) opening,
 sum(CASE WHEN created>=? AND kind='earn' THEN amount ELSE 0 END) earned,
 sum(CASE WHEN created>=? AND kind='refund' THEN amount ELSE 0 END) refunds,
 sum(CASE WHEN created>=? AND kind='settled' THEN -amount ELSE 0 END) settled,
 sum(amount) closing FROM movements GROUP BY currency`,
      code,
      end,
      code,
      end,
      start,
      start,
      start,
      start,
    );
    const lines = all(
      `SELECT b.created,b.kind,b.currency,b.amount,b.order_id ref,b.bps,b.gross,b.depth,b.channel,s.campaign
 FROM partner_book b LEFT JOIN partner_sales s USING(order_id) WHERE b.code=? AND b.created>=? AND b.created<?
 UNION ALL SELECT updated,'settled',currency,-amount,id,NULL,NULL,NULL,NULL,NULL FROM partner_requests
 WHERE code=? AND status='settled' AND updated>=? AND updated<? ORDER BY 1`,
      code,
      start,
      end,
      code,
      start,
      end,
    );
    for (const line of lines) {
      if (line.kind !== "settled") line.ref = hash(code + ":" + line.ref).slice(0, 24);
      if (line.depth) line.campaign = null;
    }
    return { month, rows, lines };
  }
  return { assign, earn, check, statement };
}
