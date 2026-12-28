import {createRecall} from "../telegram-recall.mjs";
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
    CREATE TABLE orders(id TEXT PRIMARY KEY,user_id,status,currency,amount,created);
    CREATE TABLE subscriptions(user_id,expires);
    CREATE TABLE order_terms(order_id,paid_at,snapshot);
    CREATE TABLE telegram_users(tid,uid);
    CREATE TABLE staff_roles(user_id);
    CREATE TABLE user_admin(user_id,status);
    INSERT INTO telegram_users VALUES('101','old'),('102','new');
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
  const p={id:"sku",kind:"subscription",active:true,amount:999,version:1};
  const sends=[];
  const recall=createRecall({db,now:()=>time,origin:"https://example.org",enabled:true,send:async b=>sends.push(b),
    fail:(s,m)=>{throw Error(m);},transaction:fn=>fn(),audit:()=>{},offers:uid=>marketing.offers(uid)});
  const marketing=createMarketing({recall,db,one,run,all,now:()=>time,id:()=>String(++n),fail:(status,msg)=>{throw Error(msg);},
    transaction:fn=>fn(),audit:()=>{},management:{plan:id=>id==="credits"?{...p,id,kind:"tokens"}:p,plans:()=>[p],published:()=>true},
    publicRole:()=>true,visibleCharacter:()=>{if(hidden)throw Error("hidden");}});
  const save=(kind,extra={})=>marketing.save("staff",{kind,segment:"all",plan:"sku",name:"Sale",expires:"2026-03-01",percent:15,...extra}).id;
  return {run,...marketing,save,sends,recall,setTime:v=>time=v,hide:()=>hidden=true,advance:()=>time="2026-03-02T00:00:00.000Z"};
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
  m.run("INSERT INTO orders(id,user_id,status,currency,amount) VALUES('oid','old','pending','USD',699)");
  m.run("INSERT INTO promotion_orders VALUES('oid',?,999)",coupon);
  assert.equal(m.offers("new")[0].kind,"first");
  m.run("UPDATE orders SET status='cancelled'");
  assert.equal(m.offers("new")[0].id,coupon);
});

test("Telegram requires opt-in, checks hours, deduplicates, attributes only owner opens and respects opt-out",async()=>{
  const m=fixture(),campaign=m.save("recall"),r=m.recall;
  const rule={campaign,enabled:true,firstHour:5,lastHour:12,cooldown:7,maximum:2};
  assert.throws(()=>r.configure(null,{...rule,cooldown:0}));
  r.configure(null,rule);
  m.setTime("2026-02-10T07:00:00.000Z");
  await r.tick();
  assert.equal(m.sends.length,0);
  r.command("old","remind_on","zh-CN");
  m.setTime("2026-02-10T16:00:00.000Z");
  await r.tick();
  assert.equal(m.sends.length,0);
  m.setTime("2026-02-11T07:00:00.000Z");
  await Promise.all([r.tick(),r.tick()]);
  await r.tick();
  assert.equal(m.sends.length,1);
  const key=new URL(m.sends[0].reply_markup.inline_keyboard[0][0].web_app.url).searchParams.get("recall");
  assert.equal(m.sends[0].chat_id,"101");
  const stats=()=>r.report().rules[0];
  r.open("new",key);
  assert.equal(stats().opened,0);
  r.open("old",key);r.open("old",key);
  assert.equal(stats().opened,1);
  m.event("old",{event:"interest",id:campaign});
  m.run("INSERT INTO chat_runs VALUES('old','c','completed','2026-02-12')");
  assert.equal(stats().chats,1);
  assert.equal(stats().intents,1);
  r.command("old","/stop","zh");
  assert.equal(r.report().subscribers,0);
  m.setTime("2026-02-21T07:00:00.000Z");
  await r.tick();
  assert.equal(m.sends.length,1);
});
test("first pack is independent of membership and renewal requires expiry",()=>{
  const m=fixture();
  m.save("firstPack",{plan:"credits"});
  m.save("renewal");
  m.run("INSERT INTO orders(id,user_id,status,currency,amount) VALUES('paid','old','paid','USD',999)");
  m.run("INSERT INTO order_terms VALUES('paid','2026-01-02',?)",JSON.stringify({kind:"subscription"}));
  assert.deepEqual(m.offers("old").map(o=>o.kind),["firstPack"]);
  m.run("INSERT INTO subscriptions VALUES('old','2026-02-01')");
  assert.equal(m.offers("old").length,2);
  m.run("INSERT INTO orders(id,user_id,status,currency,amount) VALUES('pack','old','refunded','USD',999)");
  m.run("INSERT INTO order_terms VALUES('pack','2026-02-02',?)",JSON.stringify({kind:"tokens"}));
  assert.deepEqual(m.offers("old").map(o=>o.kind),["renewal"]);
});
