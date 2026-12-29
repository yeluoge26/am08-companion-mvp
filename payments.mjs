import {randomBytes,createHash} from "node:crypto";

import {chainLedger} from "./chain-ledger.mjs";
import {createReader} from "./usdt-reader.mjs";

export function createPayments({db,one,all,run,id,now,transaction,fail,audit,management,marketing,commerce,limit,wallet,reader=createReader()}){
  const disabled=process.env.NODE_ENV==="production";
  db.exec(`
    CREATE TABLE IF NOT EXISTS prepaid_cards(
      id TEXT PRIMARY KEY,digest TEXT UNIQUE NOT NULL,tail TEXT NOT NULL,terms TEXT NOT NULL,
      created TEXT NOT NULL,expires TEXT NOT NULL,state TEXT NOT NULL,
      sale TEXT UNIQUE,oid TEXT UNIQUE REFERENCES orders(id),redeemed TEXT);
    CREATE TABLE IF NOT EXISTS usdt_checks(oid TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,tx TEXT,updated TEXT);
    CREATE TABLE IF NOT EXISTS usdt_invoices(
      oid TEXT PRIMARY KEY REFERENCES orders(id),chain TEXT NOT NULL,address TEXT NOT NULL,
      hex TEXT NOT NULL,units INTEGER NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL,
      tx TEXT,verified TEXT,UNIQUE(chain,tx));
  `);
  // Older databases constrained each address to one invoice. Preserve all receipts.
  if(/unique\s*\(chain,\s*hex\)/i.test(one("SELECT sql FROM sqlite_master WHERE name='usdt_invoices'").sql)){
    transaction(()=>db.exec(`
      ALTER TABLE usdt_invoices RENAME TO previous_invoices;
      CREATE TABLE usdt_invoices(oid TEXT PRIMARY KEY REFERENCES orders(id),chain TEXT NOT NULL,address TEXT NOT NULL,
        hex TEXT NOT NULL,units INTEGER NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL,tx TEXT,verified TEXT,UNIQUE(chain,tx));
      INSERT INTO usdt_invoices SELECT * FROM previous_invoices;
      DROP TABLE previous_invoices;`));
  }
  const ledger=chainLedger({db,one,all,run,now,transaction,management,audit,wallet,fail,id,limit});
  const lookup=code=>one("SELECT * FROM prepaid_cards WHERE digest=?",createHash("sha256").update(String(code||"").replace(/[\s-]/g,"").toUpperCase()).digest("hex"));
  const pool=chain=>chain==="tron"?[]:reader.networks[chain]?.addresses.filter(a=>!one("SELECT 1 FROM usdt_invoices WHERE chain=? AND hex=?",chain,a.hex))||[];
  const networks=()=>disabled?[]:wallet?Object.entries(wallet).map(([chain,n])=>({chain,network:n.network,token:n.token,status:"configured",automatic:true,remaining:ledger.addresses(chain).filter(a=>a.enabled).length})):Object.entries(reader.networks).map(([chain,n])=>({chain,status:n.status,remaining:pool(chain).length}));
  const pending=uid=>one(`SELECT i.*,j.network,j.token,o.status,o.plan FROM usdt_invoices i LEFT JOIN pool_orders po ON po.oid=i.oid LEFT JOIN pool_addresses j ON j.pid=po.pid JOIN orders o ON o.id=i.oid WHERE o.user_id=? AND o.status='pending' AND (po.oid IS NULL OR i.expires>?) ORDER BY i.created DESC LIMIT 1`,uid,now());
  const orders=uid=>all(`SELECT o.id,o.plan,o.amount,o.currency,o.status,o.created,i.units,EXISTS(SELECT 1 FROM pool_orders p WHERE p.oid=i.oid) pooled,coalesce(i.chain,'card') method
    FROM orders o LEFT JOIN usdt_invoices i ON i.oid=o.id LEFT JOIN prepaid_cards c ON c.oid=o.id
    WHERE o.user_id=? AND (i.oid IS NOT NULL OR c.oid IS NOT NULL) ORDER BY o.created DESC LIMIT 10`,uid);
  function admin(actor,b,superadmin=false){
    if(disabled&&["import","toggle","approve","reject","previewReceipt"].includes(b?.action))fail(503,"USDT disabled");
    if(["import","toggle"].includes(b?.action)){
      if(!superadmin)fail(403,"Superadmin required");
      return ledger.configure(actor,b);
    }
    if(["approve","reject","previewReceipt"].includes(b?.action))return ledger.review(actor,b);
    if(!b)return {usdtDisabled:disabled,plans:management.plans(),networks:networks(),
      ...ledger.report(),canManage:superadmin,cards:all("SELECT id,tail,json_extract(terms,'$.id') plan,state,sale,expires,oid FROM prepaid_cards ORDER BY rowid DESC LIMIT 200"),
      invoices:all("SELECT i.oid,i.chain,i.units,i.tx,i.created,i.expires,i.verified,o.status FROM usdt_invoices i JOIN orders o ON o.id=i.oid ORDER BY i.rowid DESC LIMIT 100")};
    return transaction(()=>{
      if(b.action==="issue"){
        const p=typeof b.plan==="string"&&management.plan(b.plan);
        if(!p?.active||!Number.isInteger(b.count)||b.count<1||b.count>100||!Number.isInteger(b.days)||b.days<1||b.days>730)fail(400,"Invalid card batch");
        const expires=new Date(Date.parse(now())+b.days*86400000).toISOString();
        const cards=[];
        for(let i=0;i<b.count;i++){
          const key=id(),raw=randomBytes(16).toString("hex").toUpperCase();
          run("INSERT INTO prepaid_cards(id,digest,tail,terms,created,expires,state) VALUES(?,?,?,?,?,?,'issued')",
            key,createHash("sha256").update(raw).digest("hex"),raw.slice(-6),JSON.stringify(p),now(),expires);
          cards.push({id:key,code:raw.match(/.{4}/g).join("-")});
          audit(actor,"card.issue",key,{plan:p.id,expires});
        }
        return {cards};
      }
      const c=typeof b.id==="string"&&one("SELECT * FROM prepaid_cards WHERE id=?",b.id);
      if(!c||c.state!=="issued"||c.expires<=now())fail(409,"Card unavailable");
      if(b.action==="activate"){
        const sale=String(b.sale||"").trim();
        if(!/^[A-Za-z0-9._-]{3,80}$/.test(sale)||one("SELECT 1 FROM prepaid_cards WHERE sale=?",sale))fail(409,"Invalid or duplicate sale reference");
        run("UPDATE prepaid_cards SET state='active',sale=? WHERE id=?",sale,c.id);
      }else if(b.action==="void")run("UPDATE prepaid_cards SET state='void' WHERE id=?",c.id);
      else fail(400,"Invalid action");
      audit(actor,"card."+b.action,c.id);
      return {ok:true};
    });
  }
  function makeOrder(uid,p,key,visit){
    const oid=id();
    run("INSERT INTO orders VALUES(?,?,?,?,?,'pending',?,?)",oid,uid,p.id,p.amount,p.currency,key,now());
    management.saveSnapshot(oid,p);
    commerce.order(visit,oid);
    if(p.promotion)run("INSERT INTO promotion_orders VALUES(?,?,?)",oid,p.promotion,p.listPrice);
    return oid;
  }
  function card(uid,b){
    limit("prepaid:"+uid,12,60000);
    return transaction(()=>{
      const c=lookup(b.code);
      if(c?.oid && b.action==="redeem" && one("SELECT 1 FROM orders WHERE id=? AND user_id=? AND status='paid'",c.oid,uid))return {order:c.oid,duplicate:true};
      if(!c||c.state!=="active"||c.expires<=now())fail(400,"Card unavailable");
      const p=JSON.parse(c.terms);
      if(b.action==="preview")return {plan:p,expires:c.expires,tail:c.tail};
      if(b.action!=="redeem"||b.tail!==c.tail)fail(400,"Confirm card");
      const oid=makeOrder(uid,p,"card:"+c.id,b.visit);
      management.grant(one("SELECT * FROM orders WHERE id=?",oid),"card:"+c.id);
      run("UPDATE prepaid_cards SET state='redeemed',oid=?,redeemed=? WHERE id=?",oid,now(),c.id);
      audit(uid,"card.redeem",c.id,{order:oid});
      return {order:oid};
    });
  }
  function invoice(uid,b){
    limit("invoice:"+uid,6,3600000);
    return transaction(()=>{
      if(pending(uid))fail(409,"Finish your pending transfer first");
      const p=typeof b.plan==="string"&&management.plan(b.plan);
      const auto=wallet&&Object.hasOwn(wallet,b.chain);
      const a=auto||(!wallet&&["tron","ethereum"].includes(b.chain)&&pool(b.chain)[0]);
      if(!a||!p?.active||p.currency!=="USD"||p.version!==b.planVersion)fail(409,"Network or product unavailable");
      const price=marketing.apply(uid,p,b);
      if(!Number.isSafeInteger(price.amount*10000)||price.amount<=0||price.amount!==b.amount)fail(409,"Price changed");
      const dest=auto?ledger.allocate(b.chain,price.amount):a;
      const oid=makeOrder(uid,auto?{...price,amount:dest.units/10000}:price,"usdt:"+id(),b.visit);
      if(auto)run("INSERT INTO pool_orders VALUES(?,?,?)",oid,dest.pid,price.amount);
      run("INSERT INTO usdt_invoices(oid,chain,address,hex,units,created,expires) VALUES(?,?,?,?,?,?,?)",
        oid,b.chain,dest.address,dest.hex,auto?dest.units:price.amount*10000,now(),new Date(Date.parse(now())+(auto?900000:1800000)).toISOString());
      audit(uid,"usdt.invoice",oid,{chain:b.chain});
      return pending(uid);
    });
  }
  async function verify(i,tx){
    let result;
    try{result=await reader.verify(i,tx);}catch{fail(503,"Chain temporarily unavailable");}
    return transaction(()=>{
      const order=one("SELECT * FROM orders WHERE id=?",i.oid);
      if(order.status==="paid")return {status:"confirmed"};
      if(order.status!=="pending")fail(409,"Order closed");
      run("DELETE FROM usdt_checks WHERE oid=? AND tx=?",i.oid,tx);
      if(result==="mismatch"){
        run("UPDATE usdt_invoices SET tx=NULL WHERE oid=? AND tx=?",i.oid,tx);
        return {status:result};
      }
      // Unconfirmed transaction IDs are not globally reserved by a user.
      if(result!=="confirmed"){
        run("INSERT OR IGNORE INTO usdt_checks VALUES(?,?,?)",i.oid,tx,now());
        return {status:"pending"};
      }
      if(one("SELECT 1 FROM usdt_invoices WHERE chain=? AND tx=? AND oid<>?",i.chain,tx,i.oid))fail(409,"Transaction already settled");
      run("UPDATE usdt_invoices SET tx=?,verified=? WHERE oid=?",tx,now(),i.oid);
      management.grant(order,"usdt:"+i.chain+":"+tx);
      audit(order.user_id,"usdt.verified",i.oid,{chain:i.chain,tx});
      return {status:"confirmed"};
    });
  }
  async function handle(uid,b){
    if(!b)return {networks:networks(),invoice:disabled?null:pending(uid),orders:orders(uid)};
    if(disabled&&["invoice","receipt","verify"].includes(b.action))fail(503,"USDT disabled");
    if(b.action==="receipt")return ledger.claim(uid,b);
    if(b.action==="invoice")return invoice(uid,b);
    if(b.action==="verify"){
      limit("verify:"+uid,8,60000);
      const i=pending(uid),tx=String(b.tx||"").trim().toLowerCase().replace(/^0x/,"");
      if(wallet||!i||i.oid!==b.oid||!/^[a-f0-9]{64}$/.test(tx))fail(400,"Invalid transaction");
      run("INSERT OR REPLACE INTO usdt_checks VALUES(?,?,?)",i.oid,tx,now());
      return verify(i,tx);
    }
    return card(uid,b);
  }
  let busy=false;
  async function tick(){
    if(disabled||busy)return;
    busy=true;
    try{
      await ledger.tick();
      const at=now();
      run(`UPDATE orders SET status='cancelled' WHERE status='pending' AND id IN
        (SELECT oid FROM usdt_invoices WHERE julianday(?)>julianday(expires)+1 AND oid NOT IN (SELECT oid FROM pool_orders) AND oid NOT IN (SELECT oid FROM usdt_checks))`,at);
      const due=all(`SELECT i.*,c.tx submitted FROM usdt_checks c JOIN usdt_invoices i ON i.oid=c.oid
        JOIN orders o ON c.oid=o.id WHERE o.status='pending' AND julianday(?)<=julianday(i.expires)+1
        ORDER BY c.updated LIMIT 8`,at);
      for(const i of due){
        run("UPDATE usdt_checks SET updated=? WHERE oid=?",at,i.oid);
        try{await verify(i,i.submitted);}catch{console.warn("USDT receipt pending review");}
      }
    }finally{busy=false;}
  }
  return {admin,handle,networks,tick};
}
