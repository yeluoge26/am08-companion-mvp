import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createPayments} from "../payments.mjs";

function lab(){
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE orders(id TEXT PRIMARY KEY,user_id TEXT,plan TEXT,amount INTEGER,currency TEXT,status TEXT,request_key TEXT,created TEXT)");
  let clock=Date.now(),seq=0;
  const now=()=>new Date(clock).toISOString();
  const run=(q,...args)=>db.prepare(q).run(...args);
  const events={},grants=[];
  const net={network:"local",token:"test",decimals:6,normalize:address=>({address,hex:address}),
    start:()=>1,scan:j=>({events:events[j.address]||[],cursor:2,through:clock}),
    receipt:(tx,a)=>(events[a]||[]).filter(x=>x.tx===tx)};
  const open=()=>createPayments({db,run,one:(q,...a)=>db.prepare(q).get(...a),all:(q,...a)=>db.prepare(q).all(...a),
    now,id:()=>String(++seq),wallet:{tron:net},transaction:f=>{
      db.exec("BEGIN IMMEDIATE");
      try{const v=f();db.exec("COMMIT");return v;}catch(e){db.exec("ROLLBACK");throw e;}
    },limit(){},fail(code,msg){throw Error(msg);},audit(){},
    management:{plans:()=>[],plan:()=>({id:"p",active:true,currency:"USD",version:1,amount:299}),saveSnapshot(){},
      grant:o=>{grants.push(o.id);run("UPDATE orders SET status='paid' WHERE id=?",o.id);}},
    marketing:{apply:(_,p)=>p},commerce:{order(){}}});
  const order=u=>open().handle(u,{action:"invoice",chain:"tron",plan:"p",planVersion:1,amount:299});
  const add=(i,hash,raw=i.units)=>{const e={tx:hash.repeat(64),idx:0,raw:String(raw),time:clock};(events[i.address]??=[]).push(e);return e;};
  return {db,run,open,order,add,grants,advance:ms=>clock+=ms};
}
test("address rotation, unique cents, delayed payment and replay across restarts",async()=>{
  const {db,open,order,add,advance,grants}=lab();
  assert.throws(()=>open().admin("finance",{action:"import",chain:"tron",addresses:"A B"}));
  open().admin("owner",{action:"import",chain:"tron",addresses:"A B"},true);
  const a=await order("alice"),b=await order("bob");
  assert.equal(a.address,"A");assert.equal(b.address,"B");
  assert.equal(b.units,2980000);
  advance(16*60000);
  const c=await order("alice");
  assert.equal(c.address,a.address);
  assert.equal(c.units,2970000);
  await assert.rejects(open().handle("bob",{action:"receipt",oid:a.oid}),/unavailable/);
  add(a,"1");await open().tick();await open().tick();
  assert.deepEqual(grants,[a.oid]);
  assert.equal((await open().handle("alice",{action:"receipt",oid:a.oid})).status,"paid");
  add(c,"2");add(c,"3");await open().tick();
  assert.deepEqual(grants,[a.oid,c.oid]);
  assert.ok(open().admin("owner").transfers.some(x=>x.outcome==="extra"));
  db.close();
});
test("manual review cannot redirect a matched transfer or credit an unconfirmed receipt",async()=>{
  const {db,open,order,add,run,grants}=lab();
  open().admin("owner",{action:"import",chain:"tron",addresses:"A"},true);
  const a=await order("alice"),b=await order("bob");
  const {tx}=add(a,"a");
  run("INSERT INTO pool_claims(cid,oid,state) VALUES('c',?,'pending')",b.oid);
  const review=tx=>open().admin("finance",{action:"approve",cid:"c",note:"verified",tx});
  await assert.rejects(review("e".repeat(64)),/confirmed/);
  await assert.rejects(review(tx),/Conflicting/);
  await open().tick();
  assert.deepEqual(grants,[a.oid]);
  await assert.rejects(review(tx));
  const over=add(b,"f",3010000);
  await review(over.tx);await review(over.tx);await open().tick();
  assert.deepEqual(grants,[a.oid,b.oid]);
  db.close();
});
test("amount exhaustion blocks allocation and disabling an address preserves pending settlement",async()=>{
  const {db,open,order,add,grants}=lab();
  open().admin("owner",{action:"import",chain:"tron",addresses:"A"},true);
  const rows=await Promise.all(Array.from({length:10},(_,i)=>order("u"+i)));
  assert.equal(new Set(rows.map(i=>i.units)).size,10);
  await assert.rejects(order("overflow"),/available amount/);
  open().admin("owner",{action:"toggle",pid:1,chain:"tron",enabled:0},true);
  add(rows[0],"1");await open().tick();assert.deepEqual(grants,[rows[0].oid]);
  db.close();
});

test("production refuses chain actions even with configured addresses and retains prepaid codes",async()=>{
  const prev=process.env.NODE_ENV;
  const {open,db}=lab();
  try{
    process.env.NODE_ENV="production";
    const api=open();
    assert.deepEqual(api.networks(),[]);
    assert.equal(api.admin("staff").usdtDisabled,true);
    for(const action of ["invoice","receipt","verify"])await assert.rejects(api.handle("buyer",{action}),/USDT disabled/);
    for(const action of ["import","toggle","approve","reject","previewReceipt"])assert.throws(()=>api.admin("staff",{action},true),/USDT disabled/);
    const [card]=api.admin("staff",{action:"issue",plan:"p",days:1,count:1}).cards;
    api.admin("staff",{action:"activate",id:card.id,sale:"test-sale"});
    const {tail}=await api.handle("buyer",{action:"preview",code:card.code});
    assert.ok((await api.handle("buyer",{action:"redeem",code:card.code,tail})).order);
    await api.tick();
    assert.equal(db.prepare("SELECT count(*) n FROM usdt_invoices").get().n,0);
  }finally{
    if(prev===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=prev;
    db.close();
  }
});
