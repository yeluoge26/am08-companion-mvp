import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createMarketing} from "../marketing.mjs";

function fixture(){
  const db=new DatabaseSync(":memory:");
  const run=(sql,...a)=>db.prepare(sql).run(...a);
  const one=(sql,...a)=>db.prepare(sql).get(...a);
  const all=(sql,...a)=>db.prepare(sql).all(...a);
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,role,created);
    CREATE TABLE user_activity_days(user_id,last_seen);
    CREATE TABLE orders(id TEXT PRIMARY KEY,user_id,status,currency,amount);
    CREATE TABLE subscriptions(user_id,expires);
    CREATE TABLE order_terms(order_id,paid_at);
    CREATE TABLE refunds(order_id);
    CREATE TABLE characters(id,owner_id,name);
    CREATE TABLE conversations(id,character_id);
    CREATE TABLE chat_runs(user_id,conversation_id,status,created);
    INSERT INTO users VALUES('old','user','2026-01-01'),('new','user','2026-02-09'),('staff','admin','2026-01-01');
    INSERT INTO user_activity_days VALUES('old','2026-01-31');
    INSERT INTO characters VALUES('r',NULL,'Role');
    INSERT INTO conversations VALUES('c','r');
    INSERT INTO chat_runs VALUES('old','c','failed','2026-02-01');
  `);
  let n=0,hidden=false,time="2026-02-10T00:00:00.000Z";
  const p={id:"sku",active:true,amount:999,version:1};
  const marketing=createMarketing({db,one,run,all,now:()=>time,id:()=>String(++n),fail:(status,msg)=>{throw Error(msg);},
    transaction:fn=>fn(),audit:()=>{},management:{plan:()=>p,plans:()=>[p],published:()=>true},
    publicRole:()=>true,visibleCharacter:()=>{if(hidden)throw Error("hidden");}});
  const save=(kind,extra={})=>marketing.save("staff",{kind,segment:"all",plan:"sku",name:"Sale",expires:"2026-03-01",percent:15,...extra}).id;
  return {run,...marketing,save,hide:()=>hidden=true,advance:()=>time="2026-03-02T00:00:00.000Z"};
}

test("inactivity snapshot survives account return, excludes staff, measures only subsequent successful chats",()=>{
  const m=fixture(),id=m.save("recall");
  m.queue();
  assert.equal(m.report().campaigns[0].queued,1);
  m.run("INSERT INTO user_activity_days VALUES('old','2026-02-10')");
  assert.equal(m.offers("new").length,0);
  assert.equal(m.offers("old")[0].id,id);
  for(const event of ["viewed","viewed","clicked","dismissed"]) m.event("old",{id,event});
  assert(m.offers("old")[0].quiet);
  const stats=()=>m.report().campaigns[0];
  assert.equal(stats().viewed,1);
  assert.equal(stats().returned,0);
  m.run("INSERT INTO chat_runs VALUES('old','c','completed','2026-02-20')");
  assert.equal(stats().returned,0);
  m.run("INSERT INTO chat_runs VALUES('old','c','completed','2026-02-11')");
  assert.equal(stats().returned,1);
  m.advance();
  assert.equal(m.offers("old").length,0);
});

test("role offer requires completed replies, visibility and segment; best coupon wins without stacking",()=>{
  const m=fixture(),id=m.save("role",{cid:"r",threshold:1,segment:"unpaid"});
  assert.equal(m.offers("old").length,0);
  m.run("INSERT INTO chat_runs VALUES('old','c','completed','2026-02-02')");
  assert.equal(m.offers("old")[0].id,id);
  m.hide();
  assert.equal(m.offers("old").length,0);
  m.save("first");
  const coupon=m.save("coupon",{code:"DEAL",percent:30,cap:1});
  assert.throws(()=>m.event("new",{event:"claim",code:"bad"}));
  for(const uid of ["old","new"])m.event(uid,{event:"claim",code:"deal"});
  assert.equal(m.offers("new")[0].amount,699);
  m.run("INSERT INTO orders VALUES('oid','old','pending','USD',699)");
  m.run("INSERT INTO promotion_orders VALUES('oid',?,999)",coupon);
  assert.equal(m.offers("new")[0].kind,"first");
  m.run("UPDATE orders SET status='cancelled'");
  assert.equal(m.offers("new")[0].id,coupon);
});
