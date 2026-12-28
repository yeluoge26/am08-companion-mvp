// Campaigns are immutable once launched. Pause instead of rewriting historical prices.
export function createMarketing({db,one,all,run,now,id,fail,audit,transaction,management,visibleCharacter,publicRole,recall}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS promotions(
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, plan TEXT NOT NULL,
      percent INTEGER NOT NULL, segment TEXT NOT NULL, threshold INTEGER NOT NULL,
      cid TEXT, code TEXT UNIQUE, cap INTEGER NOT NULL, starts TEXT NOT NULL,
      expires TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS promotion_contacts(
      campaign TEXT REFERENCES promotions(id), uid TEXT REFERENCES users(id) ON DELETE CASCADE,
      queued TEXT, claimed TEXT, viewed TEXT, clicked TEXT, dismissed TEXT, interest TEXT,
      PRIMARY KEY(campaign,uid));
    CREATE TABLE IF NOT EXISTS promotion_orders(
      oid TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      campaign TEXT REFERENCES promotions(id), list_price INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS promotion_by_campaign ON promotion_orders(campaign);
    CREATE INDEX IF NOT EXISTS promotion_activity ON user_activity_days(user_id,last_seen);
    CREATE INDEX IF NOT EXISTS promotion_customer ON orders(user_id,status);
  `);
  const live="active=1 AND starts<=? AND expires>?";
  const segments={
    all:"1",
    firstPack:"NOT EXISTS (SELECT 1 FROM orders o JOIN order_terms t ON t.order_id=o.id WHERE o.user_id=u.id AND t.paid_at IS NOT NULL AND json_extract(t.snapshot,'$.kind')='tokens')",
    new:"julianday(?) - julianday(u.created)<7",
    unpaid:"NOT EXISTS (SELECT 1 FROM orders o JOIN order_terms t ON t.order_id=o.id WHERE o.user_id=u.id AND t.paid_at IS NOT NULL)",
    paid:"EXISTS (SELECT 1 FROM orders o WHERE o.user_id=u.id AND o.status='paid')",
    expired:"EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id=u.id AND s.expires<=?)",
    dormant:"coalesce((SELECT max(last_seen) FROM user_activity_days WHERE user_id=u.id),u.created) <= ?"
  };
  function audience(segment,days=7,uid=null) {
    const args=segment==="dormant"?[new Date(Date.parse(now())-days*86400000).toISOString()]:
      ["expired","new"].includes(segment)?[now()]:[];
    const sql=" FROM users u WHERE u.role='user' AND "+segments[segment];
    return uid ? !!one("SELECT 1"+sql+" AND u.id=?",...args,uid) : one("SELECT count(*) n"+sql,...args).n;
  }
  // Snapshot inactivity before a returning user's first page updates last_seen.
  function queue() {
    for(const c of all("SELECT * FROM promotions WHERE kind='recall' AND "+live,now(),now())){
      const cutoff=new Date(Date.parse(now())-c.threshold*86400000).toISOString();
      run(`INSERT OR IGNORE INTO promotion_contacts(campaign,uid,queued)
        SELECT ?,u.id,? FROM users u WHERE u.role='user' AND ${segments.dormant}`,c.id,now(),cutoff);
    }
  }
  const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  function save(actor,b){
    return transaction(()=>{
      if(b.action==="push")return recall.configure(actor,b);
      if(b.action==="toggle"){
        if(typeof b.id!=="string")fail(400,"Invalid campaign");
        if(typeof b.active!=="boolean" || !one("SELECT 1 FROM promotions WHERE id=?",b.id)) fail(400,"Invalid campaign");
        run("UPDATE promotions SET active=? WHERE id=?",Number(b.active),b.id);
        audit(actor,"promotion.active",b.id,{active:b.active});
        queue();
        return {id:b.id};
      }
      const {kind,plan,percent,threshold=7,cap=0}=b;
      const segment=kind==="recall"?"dormant":kind==="first"?"unpaid":kind==="firstPack"?"firstPack":kind==="renewal"?"expired":b.segment;
      const code=kind==="coupon"?String(b.code||"").trim().toUpperCase():null;
      const name=typeof b.name==="string"?b.name.trim():"";
      const cid=kind==="role"?b.cid:null;
      if(!["first","recall","coupon","role","firstPack","renewal"].includes(kind)||!name||name.length>60||
        !Object.hasOwn(segments,segment)||(kind!=="recall"&&segment==="dormant")||
        typeof plan!=="string"||!management.plan(plan)?.active||!integer(percent,1,90)||
        !integer(threshold,1,365)||!integer(cap,0,1000000)) fail(400,"Invalid promotion");
      if((kind==="firstPack"&&management.plan(plan).kind!=="tokens")||(kind==="renewal"&&management.plan(plan).kind!=="subscription"))fail(400,"Invalid product for campaign");
      if(code!==null && (!/^[A-Z0-9_-]{4,32}$/.test(code)||one("SELECT 1 FROM promotions WHERE code=?",code))) fail(400,"Invalid or duplicate coupon");
      if(kind==="role" && (typeof cid!=="string"||!one("SELECT id FROM characters WHERE id=? AND owner_id IS NULL",cid)||!management.published(cid)||!publicRole(cid))) fail(400,"Invalid character");
      const start=b.starts?Date.parse(b.starts):Date.parse(now()),end=Date.parse(b.expires);
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end<=Date.parse(now())) fail(400,"Invalid dates");
      const key=id();
      run("INSERT INTO promotions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)",key,kind,name,plan,percent,segment,threshold,cid,code,cap,new Date(start).toISOString(),new Date(end).toISOString());
      audit(actor,"promotion.create",key,{kind,segment,plan,percent,threshold,cap,cid});
      queue();
      return {id:key};
    });
  }
  function eligible(c,uid,claim=false){
    const contact=one("SELECT * FROM promotion_contacts WHERE campaign=? AND uid=?",c.id,uid);
    if(c.kind==="recall" ? !contact?.queued : !audience(c.segment,7,uid)) return false;
    if(c.kind==="coupon" && !claim && !contact?.claimed) return false;
    if(c.kind==="firstPack" && one("SELECT 1 FROM orders o JOIN order_terms t ON t.order_id=o.id WHERE o.user_id=? AND o.status='pending' AND json_extract(t.snapshot,'$.kind')='tokens'",uid))return false;
    if(c.kind==="first" && one("SELECT 1 FROM orders WHERE user_id=? AND status='pending'",uid)) return false;
    if(c.kind==="role"){
      try { visibleCharacter(c.cid,{id:uid}); } catch { return false; }
      if(one(`SELECT count(*) n FROM chat_runs r JOIN conversations x ON x.id=r.conversation_id
        WHERE r.user_id=? AND r.status='completed' AND x.character_id=?`,uid,c.cid).n<c.threshold) return false;
    }
    const usage=one(`SELECT count(*) n,max(o.user_id=?) used FROM promotion_orders p JOIN orders o ON o.id=p.oid
      WHERE p.campaign=? AND o.status!='cancelled'`,uid,c.id);
    return !usage.used && (!c.cap||usage.n<c.cap);
  }
  function mark(c,uid,key){
    run(`INSERT INTO promotion_contacts(campaign,uid,${key}) VALUES(?,?,?)
      ON CONFLICT(campaign,uid) DO UPDATE SET ${key}=coalesce(${key},excluded.${key})`,c,uid,now());
  }
  function offers(uid){
    const best=new Map();
    for(const c of all("SELECT * FROM promotions WHERE "+live+" ORDER BY percent DESC,starts,id",now(),now())){
      if(best.has(c.plan)||!eligible(c,uid)) continue;
      const p=management.plan(c.plan);
      if(!p?.active) continue;
      const amount=Math.max(1,Math.round(p.amount*(100-c.percent)/100));
      if(amount>=p.amount)continue;
      const quiet=one("SELECT dismissed FROM promotion_contacts WHERE campaign=? AND uid=?",c.id,uid)?.dismissed;
      best.set(c.plan,{id:c.id,name:c.name,kind:c.kind,plan:p.id,pack:p.kind==="tokens",amount,
        original:p.amount,version:p.version,percent:c.percent,expires:c.expires,cid:c.cid,quiet:!!quiet});
    }
    return [...best.values()];
  }
  function event(uid,b){
    if(b.event==="claim"){
      const code=String(b.code||"").trim().toUpperCase();
      const c=one("SELECT * FROM promotions WHERE code=? AND "+live,code,now(),now());
      if(!c||!management.plan(c.plan)?.active||!eligible(c,uid,true)) fail(400,"Coupon unavailable");
      mark(c.id,uid,"claimed");
      return {plan:c.plan,pack:management.plan(c.plan).kind==="tokens"};
    }
    if(!["viewed","clicked","dismissed","interest"].includes(b.event)||
      !offers(uid).some(x=>x.id===b.id)) fail(409,"Offer unavailable");
    mark(b.id,uid,"viewed");
    if(b.event!=="viewed") mark(b.id,uid,b.event);
    return {ok:true};
  }
  function apply(uid,plan,b){
    if(one(`SELECT 1 FROM orders o JOIN promotion_orders a ON a.oid=o.id JOIN promotions c ON c.id=a.campaign
      WHERE o.user_id=? AND o.status='pending' AND (c.kind='first' OR (c.kind='firstPack' AND ?='tokens'))`,uid,plan.kind))
      fail(409,"Complete or cancel your pending first order.");
    if(!b.promotion)return plan;
    const offer=offers(uid).find(o=>o.plan===plan.id && o.id===b.promotion);
    if(!offer || offer.amount!==b.amount || b.planVersion!==plan.version)fail(409,"Offer changed. Refresh pricing.");
    return {...plan,amount:offer.amount,promotion:offer.id,listPrice:plan.amount};
  }
  function report(){
    const groups=Object.keys(segments).filter(k=>k!=="firstPack").map(key=>({key,n:audience(key)}));
    const campaigns=all("SELECT * FROM promotions ORDER BY rowid DESC").map(c=>{
      const counts=one(`SELECT count(queued) queued,count(claimed) claimed,count(viewed) viewed,
        count(clicked) clicked,count(interest) interest,count(dismissed) dismissed FROM promotion_contacts WHERE campaign=?`,c.id);
      const returned=one(`SELECT count(*) n FROM promotion_contacts m WHERE m.campaign=? AND m.viewed IS NOT NULL
        AND EXISTS (SELECT 1 FROM chat_runs r WHERE r.user_id=m.uid AND r.status='completed'
          AND r.created>m.viewed AND julianday(r.created)<=julianday(m.viewed)+7)`,c.id).n;
      const sales=all(`SELECT o.currency,count(*) orders,count(t.paid_at) settled,count(r.order_id) refunds,
        sum(CASE WHEN t.paid_at IS NOT NULL AND r.order_id IS NULL THEN o.amount ELSE 0 END) net
        FROM promotion_orders a JOIN orders o ON o.id=a.oid JOIN order_terms t ON t.order_id=o.id
        LEFT JOIN refunds r ON r.order_id=o.id WHERE a.campaign=? GROUP BY o.currency`,c.id);
      return {...c,...counts,returned,sales};
    });
    const roles=all("SELECT id,name FROM characters WHERE owner_id IS NULL ORDER BY name").filter(r=>management.published(r.id)&&publicRole(r.id));
    return {push:recall?.report(),groups,campaigns,roles,plans:management.plans(),time:now()};
  }
  return {queue,save,offers,event,apply,report};
}
