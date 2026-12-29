import {receiptImage} from "./payment-ocr.mjs";
const day=86400000;
const amount=(units,decimals)=>BigInt(units)*10n**BigInt(decimals-6);
export function chainLedger({db,one,all,run,now,transaction,management,audit,wallet,fail,id,limit}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS pool_addresses(
      pid INTEGER PRIMARY KEY,chain TEXT,network TEXT,token TEXT,decimals INTEGER,address TEXT,hex TEXT,
      enabled INTEGER DEFAULT 1,turn INTEGER DEFAULT 0,cursor INTEGER,created TEXT,checked TEXT,balance TEXT,problem TEXT,
      UNIQUE(chain,network,token,hex));
    CREATE TABLE IF NOT EXISTS pool_orders(oid TEXT PRIMARY KEY REFERENCES orders(id),pid INTEGER REFERENCES pool_addresses(pid),quoted INTEGER);
    CREATE INDEX IF NOT EXISTS pool_by_address ON pool_orders(pid);
    CREATE TABLE IF NOT EXISTS pool_transfers(pid INTEGER,tx TEXT,idx INTEGER,raw TEXT,occurred TEXT,outcome TEXT,oid TEXT,
      PRIMARY KEY(pid,tx,idx));
    CREATE TABLE IF NOT EXISTS pool_claims(cid TEXT PRIMARY KEY,oid TEXT,digest TEXT UNIQUE,preview BLOB,hint TEXT,
      state TEXT,created TEXT,note TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS claim_pending ON pool_claims(oid) WHERE state='pending';
  `);
  const source=` FROM pool_orders p JOIN usdt_invoices i ON p.oid=i.oid JOIN pool_addresses a ON a.pid=p.pid JOIN orders o ON o.id=p.oid `;
  const fields="SELECT i.*,p.pid,p.quoted,a.network,a.token,a.decimals,o.status,o.user_id";
  function addresses(chain){
    const n=wallet?.[chain];
    return n?all("SELECT * FROM pool_addresses WHERE chain=? AND network=? AND token=? ORDER BY turn,pid",chain,n.network,n.token):[];
  }
  function configure(actor,b){
    const n=wallet&&Object.hasOwn(wallet,b.chain)&&wallet[b.chain];
    if(!n)fail(400,"Unknown network");
    return transaction(()=>{
      if(b.action==="toggle"){
        if(![0,1].includes(b.enabled)||!addresses(b.chain).some(a=>a.pid===b.pid))fail(400,"Invalid address");
        run("UPDATE pool_addresses SET enabled=? WHERE pid=?",b.enabled,b.pid);
        audit(actor,"pool.toggle",String(b.pid),{enabled:b.enabled});
      }else{
        const rows=typeof b.addresses==="string"?b.addresses.trim().split(/[\s,]+/):[];
        if(!rows.length||rows.length>50)fail(400,"Invalid batch");
        for(const value of rows){
          let a;
          try{a=n.normalize(value);}catch{fail(400,"Invalid address");}
          if(!a||a.address===n.token||/^0+$/.test(a.hex)||addresses(b.chain).some(r=>r.hex===a.hex))fail(409,"Duplicate or invalid address");
          run("INSERT INTO pool_addresses(chain,network,token,decimals,address,hex,cursor,created) VALUES(?,?,?,?,?,?,?,?)",
            b.chain,n.network,n.token,n.decimals,a.address,a.hex,n.start(),now());
          audit(actor,"pool.add",a.address,{chain:b.chain});
        }
      }
      return {ok:true};
    });
  }
  function slots(chain){
    return addresses(chain).filter(a=>a.enabled).map(a=>({...a,used:new Set(all("SELECT units"+source+
      "WHERE p.pid=? AND (i.created>=? OR (o.status='pending' AND i.expires>=?))",a.pid,new Date(Date.parse(now())-3*day).toISOString(),new Date(Date.parse(now())-7*day).toISOString()).map(r=>r.units))}));
  }
  function allocate(chain,price){
    const pool=slots(chain);
    const global=new Set(pool.flatMap(a=>[...a.used]));
    // Prefer a fresh amount across the network, then reuse it only on a different address.
    for(const unique of [true,false])for(const a of pool)for(let off=0;off<Math.min(10,price);off++){
      const units=(price-off)*10000;
      if(a.used.has(units)||(unique&&global.has(units)))continue;
      run("UPDATE pool_addresses SET turn=(SELECT max(turn)+1 FROM pool_addresses) WHERE pid=?",a.pid);
      return {...a,units};
    }
    fail(409,"No available amount. Try another network.");
  }
  function grant(j,e,actor,manual=false){
    const order=one("SELECT * FROM orders WHERE id=?",j.oid);
    if(order.status!=="pending"||one("SELECT 1 FROM usdt_invoices WHERE chain=? AND tx=?",j.chain,e.tx))
      fail(409,"Already processed");
    run("UPDATE usdt_invoices SET tx=?,verified=? WHERE oid=?",e.tx,now(),j.oid);
    run("UPDATE pool_transfers SET oid=?,outcome=? WHERE pid=? AND tx=? AND idx=?",j.oid,manual?"manual":"matched",j.pid,e.tx,e.idx);
    management.grant(order,"usdt:"+j.chain+":"+e.tx);
    run("UPDATE pool_claims SET state=? WHERE oid=? AND state='pending'",manual?"approved":"resolved",j.oid);
    audit(actor,manual?"pool.manual":"pool.matched",j.oid,{tx:e.tx,raw:e.raw});
  }
  function record(a,e){
    if(!/^[a-f0-9]{64}$/.test(e.tx)||!/^\d+$/.test(e.raw)||!Number.isSafeInteger(e.idx)||!Number.isSafeInteger(e.time))throw Error();
    const at=new Date(e.time).toISOString();
    if(!run("INSERT OR IGNORE INTO pool_transfers VALUES(?,?,?,?,?,'unmatched',NULL)",a.pid,e.tx,e.idx,e.raw,at).changes)return;
    const exact=all(fields+source+"WHERE p.pid=?",a.pid).filter(j=>amount(j.units,a.decimals)===BigInt(e.raw)&&
      e.time>=Math.floor(Date.parse(j.created)/1000)*1000&&(j.status==="pending"||e.time<=Date.parse(j.created)+3*day));
    const j=exact[0];
    const outcome=exact.length>1?"ambiguous":!j?"amount_mismatch":j.status!=="pending"?"extra":e.time>Date.parse(j.expires)+7*day?"late":
      one("SELECT 1 FROM usdt_invoices WHERE chain=? AND tx=?",a.chain,e.tx)?"duplicate":null;
    if(!outcome)return grant(j,e,j.user_id);
    run("UPDATE pool_transfers SET outcome=? WHERE pid=? AND tx=? AND idx=?",outcome,a.pid,e.tx,e.idx);
  }
  async function tick(){
    if(!wallet)return;
    const cutoff=Date.parse(now())-7*day;
    for(const chain of Object.keys(wallet)){
      const n=wallet[chain];
      for(const a of addresses(chain)){
        const active=one("SELECT max(i.expires) until"+source+"WHERE p.pid=?",a.pid);
        if(!active.until||Date.parse(active.until)<cutoff)continue;
        try{
          const batch=await n.scan({...a,created:new Date(Math.max(cutoff,Date.parse(a.created))).toISOString()});
          transaction(()=>{
            for(const e of batch.events)record(a,e);
            run("UPDATE pool_addresses SET cursor=max(cursor,?),checked=?,problem=NULL WHERE pid=?",batch.cursor,now(),a.pid);
          });
          if(n.balance)run("UPDATE pool_addresses SET balance=? WHERE pid=?",await n.balance(a.address),a.pid);
        }catch{run("UPDATE pool_addresses SET problem='rpc_error' WHERE pid=?",a.pid);}
      }
    }
    run("UPDATE pool_claims SET preview=NULL WHERE created<? AND state!='pending'",new Date(Date.parse(now())-30*day).toISOString());
  }
  async function claim(uid,b){
    limit("receipt:"+uid,6,3600000);
    const j=typeof b.oid==="string"&&one(fields+source+"WHERE i.oid=? AND o.user_id=?",b.oid,uid);
    if(j?.status==="paid")return {ok:true,status:"paid"};
    if(!j||j.status!=="pending"||Date.parse(j.expires)+7*day<Date.parse(now()))fail(409,"Order unavailable");
    if(one("SELECT 1 FROM pool_claims WHERE oid=? AND state='pending'",j.oid))return {ok:true,status:"pending"};
    const img=await receiptImage(b.image,fail);
    const n=wallet?.[j.chain];
    const candidates=all("SELECT DISTINCT tx FROM pool_transfers WHERE pid=? AND occurred>=? AND oid IS NULL ORDER BY occurred DESC LIMIT 100",j.pid,new Date(Date.parse(j.created)-1000).toISOString());
    // A partial reading may suggest a known receipt to staff. Never submit it as proof.
    const hints=candidates.filter(({tx})=>img.fragments?.some(line=>{
      let hits=0;
      for(let i=0;i<=52;i+=12)if(line.includes(tx.slice(i,i+12)))hits++;
      return hits>=2;
    }));
    const hint=hints.length===1?hints[0].tx:img.hash;
    let evidence=[];
    if(img.hash&&n?.network===j.network&&n.token===j.token){
      try{evidence=await n.receipt(img.hash,j.address)||[];}catch{}
    }
    return transaction(()=>{
      for(const e of evidence)record(j,e);
      if(one("SELECT status FROM orders WHERE id=?",j.oid)?.status==="paid")return {ok:true,status:"paid"};
      if(!one("SELECT 1 FROM orders WHERE id=? AND status='pending'",j.oid))fail(409,"Order closed");
      const cid=id();
      if(!run("INSERT OR IGNORE INTO pool_claims VALUES(?,?,?,?,?,'pending',?,NULL)",cid,j.oid,img.digest,img.preview,hint,now()).changes)fail(409,"Already submitted");
      audit(uid,"pool.claim",j.oid,{cid});
      return {ok:true,recognized:!!hint};
    });
  }
  async function review(actor,b){
    const c=typeof b.cid==="string"&&one("SELECT * FROM pool_claims WHERE cid=?",b.cid);
    if(!c)fail(404,"Not found");
    if(b.action==="previewReceipt"){
      audit(actor,"pool.preview",c.oid,{cid:c.cid});
      return {image:c.preview?Buffer.from(c.preview).toString("base64"):null};
    }
    const note=String(b.note||"").trim();
    if(c.state==="approved"||c.state==="resolved")return {ok:true,status:"paid"};
    if(c.state!=="pending"||note.length<4||note.length>300)fail(409,"Review and reason required");
    const j=one(fields+source+"WHERE i.oid=?",c.oid);
    let e;
    if(b.action==="approve"){
      const n=wallet?.[j.chain],tx=String(b.tx||"").trim().toLowerCase().replace(/^0x/,"");
      if(!n||n.token!==j.token||n.network!==j.network||!/^[a-f0-9]{64}$/.test(tx))fail(409,"Invalid transaction");
      let rows;
      try{rows=await n.receipt(tx,j.address);}catch{fail(503,"Chain unavailable");}
      if(rows?.length!==1)fail(409,"No unique confirmed receipt");
      e=rows[0];
      if(e.tx!==tx||e.time<Math.floor(Date.parse(j.created)/1000)*1000||e.time>Date.parse(j.expires)+7*day||
        BigInt(e.raw)<amount(j.units,j.decimals))fail(409,"Amount or time mismatch");
    }else if(b.action!=="reject")fail(400,"Invalid review");
    return transaction(()=>{
      if(one("SELECT status FROM orders WHERE id=?",c.oid)?.status==="paid")return {ok:true,status:"paid"};
      if(!run("UPDATE pool_claims SET note=?,state=? WHERE cid=? AND state='pending'",note,e?"approved":"rejected",c.cid).changes)fail(409,"Review closed");
      if(e){
        const others=all(fields+source+"WHERE p.pid=? AND p.oid<>?",j.pid,j.oid);
        if(others.some(o=>e.time<=(o.status==="pending"?Date.parse(o.expires)+7*day:Date.parse(o.created)+3*day)&&amount(o.units,o.decimals)===BigInt(e.raw)&&Math.floor(Date.parse(o.created)/1000)*1000<=e.time))fail(409,"Conflicting order");
        if(one("SELECT 1 FROM usdt_invoices WHERE chain=? AND tx=?",j.chain,e.tx))fail(409,"Already credited");
        run("INSERT OR IGNORE INTO pool_transfers VALUES(?,?,?,?,?,'unmatched',NULL)",j.pid,e.tx,e.idx,e.raw,new Date(e.time).toISOString());
        grant(j,e,actor,true);
      }
      audit(actor,"pool."+b.action,c.oid,{cid:c.cid,note});
      return {ok:true};
    });
  }
  function report(){
    const pool=Object.keys(wallet||{}).flatMap(chain=>addresses(chain)).map(a=>{
      const received=all("SELECT raw FROM pool_transfers WHERE pid=?",a.pid).reduce((s,r)=>s+BigInt(r.raw),0n);
      return {...a,received:String(received),active:one("SELECT count(*) n"+source+"WHERE p.pid=? AND o.status='pending' AND i.expires>?",a.pid,now()).n};
    });
    return {pool,claims:all("SELECT cid,c.oid,hint,state,c.created,note,i.chain,i.address,i.units FROM pool_claims c JOIN usdt_invoices i ON i.oid=c.oid ORDER BY state='pending' DESC,c.rowid DESC LIMIT 200"),
      transfers:all("SELECT t.*,a.chain,a.address,a.decimals FROM pool_transfers t JOIN pool_addresses a USING(pid) ORDER BY t.rowid DESC LIMIT 200")};
  }
  return {allocate,tick,report,configure,addresses,claim,review};
}
