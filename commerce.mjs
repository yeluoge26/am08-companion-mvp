import { createHash } from "node:crypto";

const stages = ["visit","profile","chat","wall","shop","intent"];
export function createCommerce({db, now, fail, management}) {
  const rows=(sql,...args)=>db.prepare(sql).all(...args);
  db.exec(`
    CREATE TABLE IF NOT EXISTS commerce_start (id INTEGER PRIMARY KEY, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS commerce_events (
      visitor TEXT NOT NULL, stage TEXT NOT NULL, cid TEXT NOT NULL, plan TEXT NOT NULL,
      created TEXT NOT NULL, PRIMARY KEY(visitor,stage,cid,plan));
    CREATE INDEX IF NOT EXISTS commerce_time ON commerce_events(created);
    CREATE INDEX IF NOT EXISTS commerce_paid ON order_terms(paid_at);
    CREATE INDEX IF NOT EXISTS commerce_runs ON chat_runs(user_id,created);
  `);
  db.exec("CREATE TABLE IF NOT EXISTS commerce_orders(order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE, visitor TEXT NOT NULL)");
  // Seed editable catalog entries once. Never replace existing pack prices or enable payments.
  if (!rows("SELECT 1 FROM commerce_start").length) {
    if(!management.plans(true).some(p=>p.kind==="tokens")){
      for(const [tokens,amount] of [[300,299],[1200,999],[3000,2199]]){
        const id="credits-"+tokens;
        db.prepare("INSERT OR IGNORE INTO product_plans VALUES(?,?,1)").run(id,JSON.stringify({
          id,name:String(tokens),tokens,amount,originalAmount:amount,kind:"tokens",currency:"USD",
          cycleUnit:"month",cycleCount:1,months:1,active:true,recommended:tokens===1200,region:"GLOBAL",benefits:""
        }));
      }
    }
    db.prepare("INSERT OR IGNORE INTO commerce_start VALUES(1,?)").run(now());
  }
  function order(visitor,id){
    if(typeof visitor==="string" && /^[a-zA-Z0-9-]{16,64}$/.test(visitor))
      db.prepare("INSERT OR IGNORE INTO commerce_orders VALUES(?,?)").run(id,createHash("sha256").update(visitor).digest("hex"));
  }
  function write(visitor,stage,cid="",plan="") {
    if(typeof visitor!=="string" || !/^[a-zA-Z0-9-]{16,64}$/.test(visitor)) return false;
    const key=createHash("sha256").update(visitor).digest("hex");
    db.prepare("INSERT OR IGNORE INTO commerce_events VALUES(?,?,?,?,?)").run(key,stage,cid,plan,now());
    return true;
  }
  function record({visitor,stage,cid,plan}) {
    if(!stages.includes(stage)) fail(400,"Invalid stage");
    const role=["profile","chat","wall"].includes(stage);
    if(role && (typeof cid!=="string" || !rows("SELECT 1 FROM characters WHERE id=? AND owner_id IS NULL",cid).length)) fail(400,"Invalid character");
    if(stage==="intent" && (typeof plan!=="string" || !management.plan(plan)?.active)) fail(400,"Invalid plan");
    if(!write(visitor,stage,role?cid:"",stage==="intent"?plan:"")) fail(400,"Invalid visit");
    return {ok:true};
  }
  function registered(visitor) {
    // A missing or invalid analytics identifier must never block registration.
    try { write(visitor,"signup"); } catch { console.warn("Registration analytics unavailable"); }
  }
  function report(params) {
    const today=now().slice(0,10);
    const to=params.get("to")||today;
    const from=params.get("from")||new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10);
    const valid=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
    if(!valid(from)||!valid(to)||from>to||to>today||Date.parse(to)-Date.parse(from)>92*86400000) fail(400,"Invalid range");
    const range=[from+"T00:00:00.000Z",new Date(Date.parse(to)+86400000).toISOString()];
    const query=sql=>rows(sql,...range);
    const count=sql=>query(sql)[0].n;
    const visitors=new Map(), roles=new Map(), plans=new Map();
    const role=id=>{
      if(!roles.has(id)) roles.set(id,{id,views:0,opens:0,walls:0,signups:0,replies:0,failed:0,paid:{}});
      return roles.get(id);
    };
    for(const e of query("SELECT * FROM commerce_events WHERE created>=? AND created<? ORDER BY created,rowid")){
      if(!visitors.has(e.visitor)) visitors.set(e.visitor,{step:0,seen:new Set()});
      const v=visitors.get(e.visitor);
      if(e.stage===stages[v.step]) { v.step++; if(e.stage==="intent") v.intent=e.created; }
      if(e.stage==="signup" && v.seen.has("chat")) v.afterChat=true;
      v.seen.add(e.stage);
      if(e.cid){
        role(e.cid)[{profile:"views",chat:"opens",wall:"walls"}[e.stage]]++;
        v.last=e.cid;
      }
      if(e.stage==="signup"&&v.last) role(v.last).signups++;
      if(e.plan) plans.set(e.plan,(plans.get(e.plan)||0)+1);
    }
    for (const e of query(`SELECT c.visitor,o.created,t.paid_at FROM commerce_orders c
      JOIN orders o ON o.id=c.order_id JOIN order_terms t ON t.order_id=o.id
      WHERE o.created>=? AND o.created<?`)){
      const v=visitors.get(e.visitor);
      if (!v) continue;
      v.seen.add("order");
      if(v.step===stages.length && v.intent<=e.created) v.step++;
      if(e.paid_at && e.paid_at<range[1]){
        v.seen.add("paid");
        if(v.step===stages.length+1 && v.intent<=e.created) v.step++;
      }
    }
    const sessions=[...visitors.values()];
    const funnel=[...stages,"order","paid"].map((stage,i)=>({stage,total:sessions.filter(v=>v.seen.has(stage)).length,ordered:sessions.filter(v=>v.step>i).length}));
    for(const sql of [
      "SELECT c.id cid,r.status,count(*) n FROM chat_runs r JOIN conversations x ON x.id=r.conversation_id JOIN characters c ON c.id=x.character_id JOIN users u ON u.id=r.user_id WHERE r.created>=? AND r.created<? AND c.owner_id IS NULL AND u.role='user' GROUP BY c.id,r.status",
      "SELECT character_id cid,status,count(*) n FROM guest_runs WHERE created>=? AND created<? GROUP BY character_id,status"
    ]) for(const r of query(sql)){
      if(r.status==="completed")role(r.cid).replies+=r.n;
      if(r.status==="failed")role(r.cid).failed+=r.n;
    }
    // Attribution is evaluated at order creation, before settlement; no browser claims determine revenue.
    const money=db.prepare(`WITH movements AS (
      SELECT order_id,1 sale FROM order_terms WHERE paid_at>=? AND paid_at<?
      UNION ALL SELECT order_id,0 FROM refunds WHERE created>=? AND created<?
    ) SELECT o.currency,sum(o.amount*m.sale) gross,sum(o.amount*(1-m.sale)) refunds,
      count(distinct CASE WHEN m.sale THEN o.user_id END) payers,sum(m.sale) paid
      FROM movements m JOIN orders o ON o.id=m.order_id JOIN users u ON u.id=o.user_id WHERE u.role='user' GROUP BY o.currency`).all(...range,...range);
    for(const o of query(`SELECT o.currency,o.amount,(
      SELECT x.character_id FROM chat_runs r JOIN conversations x ON x.id=r.conversation_id
      WHERE r.user_id=o.user_id AND r.status='completed' AND r.completed<=o.created
      AND julianday(r.completed)>=julianday(o.created)-7 ORDER BY r.completed DESC,r.rowid DESC LIMIT 1
      ) cid FROM orders o JOIN order_terms t ON t.order_id=o.id JOIN users u ON u.id=o.user_id
      WHERE t.paid_at>=? AND t.paid_at<? AND u.role='user'`)){
      if(o.cid){const p=role(o.cid).paid;p[o.currency]=(p[o.currency]||0)+o.amount;}
    }
    const characters=[];
    for(const c of rows("SELECT id,name FROM characters WHERE owner_id IS NULL")){
      if(roles.has(c.id)) characters.push({...roles.get(c.id),name:c.name});
    }
    const acquisition=["visit","profile","chat","signup"].map((stage,i)=>({
      stage,total:sessions.filter(v=>v.seen.has(stage)).length,
      ordered:i<3?funnel[i].ordered:sessions.filter(v=>v.step>=3 && v.afterChat).length
    }));
    return {from,to,acquisition,started:rows("SELECT created FROM commerce_start")[0].created,funnel,money,characters,
      plans:[...plans].map(([id,n])=>({id,n,name:management.plan(id)?.name||id})),
      registrations:count("SELECT count(*) n FROM users WHERE created>=? AND created<? AND role='user'"),
      redemptions:count("SELECT count(*) n FROM invite_redemptions WHERE created>=? AND created<?"),
      orders:count("SELECT count(*) n FROM orders o JOIN users u ON u.id=o.user_id WHERE o.created>=? AND o.created<? AND u.role='user'")};
  }
  return {record,registered,report,order};
}
