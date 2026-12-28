import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { partnerLedger } from "../partner-ledger.mjs";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY)");
  let day = 1,
    seq = 0;
  const run = (q, ...a) => db.prepare(q).run(...a);
  const ledger = partnerLedger({
    db,
    run,
    one: (q, ...a) => db.prepare(q).get(...a),
    all: (q, ...a) => db.prepare(q).all(...a),
    now: () => new Date(Date.UTC(2026, 0, day)).toISOString(),
    id: () => String(++seq),
    fail: (status, msg) => {
      throw new Error(msg);
    },
    text: (v) => v,
    audit() {},
    transaction: (f) => {
      db.exec("BEGIN");
      try {
        const v = f();
        db.exec("COMMIT");
        return v;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  });
  db.exec(
    "INSERT INTO users VALUES('member'); INSERT INTO partners VALUES('p','p@example.test','test','unused',1250,1,'');INSERT INTO partner_refs VALUES('member','p','web','')",
  );
  return {
    earn: (id, currency = "USD") => ledger.earn({ id, currency, amount: 999, user_id: "member" }),
    reverse: ledger.reverse,
    advance: () => (day += 7),
    balance: (currency) => ledger.balances("p").find((b) => b.currency === currency),
    request: (currency, amount) => ledger.request("p", currency, amount).id,
    review: (id, action, note = "ok") => ledger.review("operator", { id, action, note }),
    changeRate: () => run("UPDATE partners SET bps=2000"),
  };
}
test("currency isolation, frozen reversal and rate snapshot", (t) => {
  const f = fixture(t);
  f.earn("a");
  f.earn("a");
  f.earn("b", "JPY");
  f.changeRate();
  assert.equal(f.balance("USD").frozen, 124);
  f.reverse("a");
  f.reverse("a");
  f.earn("c");
  assert.equal(f.balance("USD").total, 199);
  assert.equal(f.balance("JPY").total, 124);
  assert.throws(() => f.request("USD", 199));
  f.advance();
  assert.throws(() => f.request("USD", 124));
  f.request("USD", 199);
  f.request("JPY", 124);
  assert.throws(() => f.request("JPY", 124));
});
test("refund voids approved requests, receipts cannot be reused, settled refunds carry forward", (t) => {
  const f = fixture(t);
  f.earn("a");
  f.earn("b");
  f.earn("c", "JPY");
  f.advance();
  const first = f.request("USD", 248);
  f.review(first, "approved");
  f.reverse("a");
  assert.throws(() => f.review(first, "settled"));
  const next = f.request("USD", 124);
  f.review(next, "approved");
  f.review(next, "settled", "receipt-01");
  f.reverse("b");
  assert.equal(f.balance("USD").available, -124);
  const third = f.request("JPY", 124);
  f.review(third, "approved");
  assert.throws(() => f.review(third, "settled", "receipt-01"));
  assert.equal(f.balance("JPY").reserved, 124);
  f.review(third, "rejected");
  assert.equal(f.balance("JPY").available, 124);
});
