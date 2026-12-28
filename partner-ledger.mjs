// Amounts are integer minor units. Accrual and reversal run in the order transaction.
export function partnerLedger({ db, one, all, run, id, now, fail, audit, transaction, text }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS partners(
 code TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,digest TEXT NOT NULL,
 bps INTEGER NOT NULL CHECK(bps BETWEEN 0 AND 10000),active INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS partner_refs(
 uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, code TEXT NOT NULL REFERENCES partners(code),
 channel TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS refs_by_partner ON partner_refs(code,channel);
CREATE TABLE IF NOT EXISTS partner_entries(
 order_id TEXT NOT NULL,kind TEXT NOT NULL,code TEXT NOT NULL REFERENCES partners(code),
 channel TEXT NOT NULL,currency TEXT NOT NULL,gross INTEGER NOT NULL,bps INTEGER NOT NULL,
 amount INTEGER NOT NULL,created TEXT NOT NULL,available TEXT NOT NULL,PRIMARY KEY(order_id,kind));
CREATE INDEX IF NOT EXISTS entries_by_partner ON partner_entries(code,currency,available);
CREATE TABLE IF NOT EXISTS partner_requests(
 id TEXT PRIMARY KEY,code TEXT NOT NULL REFERENCES partners(code),currency TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0),status TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',reference TEXT UNIQUE);
CREATE UNIQUE INDEX IF NOT EXISTS partner_open ON partner_requests(code,currency) WHERE status IN ('pending','approved');
CREATE INDEX IF NOT EXISTS requests_by_partner ON partner_requests(code,created);
`);
  function earn(order) {
    const p = one(
      "SELECT p.code,p.bps,r.channel FROM partner_refs r JOIN partners p ON p.code=r.code WHERE uid=? AND p.active=1",
      order.user_id,
    );
    if (!p || !p.bps || order.amount <= 0) return;
    const amount = Number((BigInt(order.amount) * BigInt(p.bps)) / 10000n);
    if (!amount) return;
    const at = now(),
      available = new Date(Date.parse(at) + 7 * 86400000).toISOString();
    run(
      "INSERT INTO partner_entries VALUES(?,'earn',?,?,?,?,?,?,?,?) ON CONFLICT(order_id,kind) DO NOTHING",
      order.id,
      p.code,
      p.channel,
      order.currency,
      order.amount,
      p.bps,
      amount,
      at,
      available,
    );
  }
  function reverse(oid) {
    const entry = one("SELECT * FROM partner_entries WHERE order_id=? AND kind='earn'", oid);
    if (!entry) return;
    const at = now();
    if (
      !run(
        "INSERT INTO partner_entries VALUES(?,'refund',?,?,?,?,?,?,?,?) ON CONFLICT(order_id,kind) DO NOTHING",
        oid,
        entry.code,
        entry.channel,
        entry.currency,
        -entry.gross,
        entry.bps,
        -entry.amount,
        at,
        entry.available,
      ).changes
    )
      return;
    if (entry.available <= at) {
      const pending = one(
        "SELECT id FROM partner_requests WHERE code=? AND currency=? AND status IN ('pending','approved')",
        entry.code,
        entry.currency,
      );
      if (pending) {
        run(
          "UPDATE partner_requests SET status='rejected',note='退款后请重新申请',updated=? WHERE id=?",
          at,
          pending.id,
        );
        audit(null, "partner.reversal", pending.id, { order: oid });
      }
    }
  }
  function balances(code) {
    const at = now();
    return all(
      `WITH sums AS (SELECT currency,sum(amount) total,
 sum(CASE WHEN available>? THEN amount ELSE 0 END) frozen FROM partner_entries WHERE code=? GROUP BY currency),
 payouts AS (SELECT currency,sum(CASE WHEN status='settled' THEN amount ELSE 0 END) settled,
 sum(CASE WHEN status IN ('pending','approved') THEN amount ELSE 0 END) reserved FROM partner_requests WHERE code=? GROUP BY currency)
 SELECT currency,total,frozen,coalesce(settled,0) settled,coalesce(reserved,0) reserved,
 total-frozen-coalesce(settled,0)-coalesce(reserved,0) available FROM sums LEFT JOIN payouts USING(currency)`,
      at,
      code,
      code,
    );
  }
  function request(code, currency, expected) {
    return transaction(() => {
      const b = balances(code).find((x) => x.currency === currency);
      if (
        !one("SELECT 1 FROM partners WHERE code=? AND active=1", code) ||
        !b ||
        b.reserved ||
        b.available <= 0 ||
        expected !== b.available
      )
        fail(409, "可结算余额已变动，请刷新");
      const key = id(),
        at = now();
      run(
        "INSERT INTO partner_requests(id,code,currency,amount,status,created,updated) VALUES(?,?,?,?,'pending',?,?)",
        key,
        code,
        currency,
        b.available,
        at,
        at,
      );
      audit(null, "partner.request", key, { code, currency, amount: b.available });
      return { id: key };
    });
  }
  function review(actor, body) {
    return transaction(() => {
      const row = one("SELECT * FROM partner_requests WHERE id=?", text(body.id, 64));
      const next = body.action;
      if (
        !row ||
        !(
          (next === "approved" && row.status === "pending") ||
          (next === "settled" && row.status === "approved") ||
          (next === "rejected" && ["pending", "approved"].includes(row.status))
        )
      )
        fail(409, "结算状态已变更");
      if (next !== "rejected" && !one("SELECT 1 FROM partners WHERE code=? AND active=1", row.code))
        fail(409, "代理已停用");
      const note = text(body.note, 160),
        reference = next === "settled" ? note : null;
      if (reference && one("SELECT 1 FROM partner_requests WHERE reference=?", reference))
        fail(409, "凭证已使用");
      run(
        "UPDATE partner_requests SET status=?,note=?,reference=?,updated=? WHERE id=?",
        next,
        note,
        reference,
        now(),
        row.id,
      );
      audit(actor, "partner." + next, row.id, {
        code: row.code,
        currency: row.currency,
        amount: row.amount,
        note,
      });
      return { ok: true };
    });
  }
  return { earn, reverse, balances, request, review };
}
