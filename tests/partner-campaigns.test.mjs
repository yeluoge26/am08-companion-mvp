import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { partnerLedger } from "../partner-ledger.mjs";
import { partnerCampaigns } from "../partner-campaigns.mjs";
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,role TEXT);
 CREATE TABLE orders(user_id TEXT,status TEXT);
 CREATE TABLE user_activity_days(user_id TEXT,day TEXT);
 CREATE TABLE partner_touch(visitor TEXT PRIMARY KEY,code,channel,expires);
 CREATE TABLE partner_traffic(day,code,channel,n,PRIMARY KEY(day,code,channel));
 `);
  const run = (q, ...args) => db.prepare(q).run(...args),
    one = (q, ...args) => db.prepare(q).get(...args);
  let n = 0,
    day = 1;
  const deps = {
    db,
    run,
    one,
    all: (q, ...args) => db.prepare(q).all(...args),
    hash: (x) => x,
    now: () => new Date(Date.UTC(2026, 0, day)).toISOString(),
    text: (x) => x,
    id: () => String(++n).padStart(32, "0"),
    fail: (status, msg) => {
      throw Error(msg);
    },
    audit() {},
    transaction: (fn) => {
      db.exec("BEGIN");
      try {
        const v = fn();
        db.exec("COMMIT");
        return v;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const l = partnerLedger(deps),
    c = partnerCampaigns(deps);
  const p = "a".repeat(32),
    q = "b".repeat(32);
  for (const id of [p, q])
    run("INSERT INTO partners VALUES(?,?,?,'unused',1000,1,'')", id, id + "@example.test", id);
  const key = c.manage(p, { source: "newsletter", name: "spring" }, null).key;
  function register(uid, visitor, addr = uid + "@example.test") {
    run("INSERT INTO users VALUES(?,?,'user')", uid, addr);
    assert.ok(c.visit(visitor, key, "web"));
    deps.transaction(() => c.bind(uid, visitor));
  }
  return { l, c, p, q, key, run, one, register, set: (v) => (day = v) };
}
test("campaign ownership, new-account eligibility, browser reuse and burst settlement hold", (t) => {
  const { c, l, p, q, key, register, one, set } = setup(t);
  assert.throws(() => c.manage(q, { key, active: false }, null));
  register("self", "first", p + "@example.test");
  register("member", "browser");
  register("again", "browser");
  assert.equal(one("SELECT count(*) n FROM partner_refs").n, 1);
  for (const reason of ["self", "repeat"])
    assert.ok(one("SELECT id FROM partner_flags WHERE reason=?", reason));
  for (let i = 0; i < 9; i++) register("u" + i, "v" + i);
  assert.ok(c.report(p).hold);
  l.earn({ id: "sale", user_id: "member", amount: 999, currency: "USD" });
  set(10);
  assert.throws(() => l.request(p, "USD", 99));
  const alert = one("SELECT id FROM partner_flags WHERE reason='burst'");
  c.resolve("operator", { key: alert.id, note: "Reviewed" });
  assert.throws(() => c.resolve("operator", { key: alert.id, note: "repeat" }));
  assert.ok(l.request(p, "USD", 99));
});
test("exact day retention uses completed UTC days and non-refunded payers only", (t) => {
  const { c, p, register, set, run } = setup(t);
  register("member", "browser");
  run("INSERT INTO orders VALUES('member','refunded')");
  for (const day of [2, 8, 31])
    run(
      "INSERT INTO user_activity_days VALUES('member',?)",
      new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10),
    );
  set(2);
  assert.equal(c.report(p).rows[0].eligible1, 0);
  set(9);
  const r = c.report(p).rows[0];
  assert.deepEqual([r.d1, r.eligible1, r.d7, r.eligible7, r.eligible30, r.paid], [1, 1, 1, 1, 0, 0]);
  set(32);
  assert.equal(c.report(p).rows[0].d30, 1);
});
test("monthly opening + net commissions - settlements equals closing across a month boundary", (t) => {
  const { l, p, register, set } = setup(t);
  register("member", "browser");
  l.earn({ id: "sale", user_id: "member", amount: 500, currency: "USD" });
  set(32);
  l.reverse("sale");
  assert.equal(l.statement(p, "2026-01").rows[0].closing, 50);
  const feb = l.statement(p, "2026-02").rows[0];
  assert.deepEqual([feb.opening, feb.refunds, feb.closing], [50, -50, 0]);
  assert.throws(() => l.statement(p, "2026-13"));
});
