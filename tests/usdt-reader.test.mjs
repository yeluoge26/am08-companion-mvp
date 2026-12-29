import {test} from "node:test";
import assert from "node:assert/strict";
import {addressHex,createReader} from "../usdt-reader.mjs";
const tron="TG1YyTqihYBVjbzaoEm5gUdiZDNwHndhRg";
const eth="0x"+"42".repeat(20),tx="3".repeat(64);
const time=Date.parse("2026-12-01T00:05:00Z");
const period={created:new Date(time-60000).toISOString(),expires:new Date(time+60000).toISOString(),units:9990000};
const topic="ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
function fixture(chain){
  const dest=chain==="tron"?tron:eth;
  const log={address:chain==="tron"?"a614f803b6fd780986a42c78ec9c7f77e6ded13c":"0xdac17f958d2ee523a2206206994597c13d831ec7",
    topics:[topic,"9".repeat(64),addressHex(chain,dest).padStart(64,"0")],data:period.units.toString(16).padStart(64,"0")};
  const receipt={status:"0x1",blockHash:"0xabc",blockNumber:"0x123",transactionHash:"0x"+tx,logs:[log]};
  const block={number:"0x123",timestamp:"0x"+(time/1000).toString(16),hash:"0xabc"};
  const tr={id:tx,blockNumber:123,receipt:{result:"SUCCESS"},blockTimeStamp:time,log:[log]};
  const rpc={eth_chainId:"0x1",eth_getBlockByNumber:block,eth_getTransactionReceipt:receipt};
  const reader=createReader({USDT_TRON_ADDRESSES:tron,USDT_ETHEREUM_ADDRESSES:eth},async(url,opts)=>{
    const {method}=JSON.parse(opts.body);
    if(method)assert.ok(Object.hasOwn(rpc,method));
    else assert.match(url,/walletsolidity\/gettransactioninfobyid$/);
    return {ok:true,json:async()=>method?{result:rpc[method]}:tr};
  });
  return {check:(args={})=>reader.verify({...period,address:dest,chain,...args},tx),tr,rpc,log,block,receipt};
}
test("TRON checksum and token contract",()=>{
  assert.equal(addressHex("tron","TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"),"a614f803b6fd780986a42c78ec9c7f77e6ded13c");
  assert.throws(()=>addressHex("tron",tron.slice(0,-1)+"x"));
});
for(const chain of ["ethereum","tron"])test(chain+" checks receipt, token, recipient, time and integer units",async()=>{
  const f=fixture(chain);
  assert.equal(await f.check(),"confirmed");
  assert.equal(await f.check({units:1}),"mismatch");
  assert.equal(await f.check({expires:new Date(time-1).toISOString()}),"mismatch");
  f.log.topics[2]="0".repeat(64);
  assert.equal(await f.check(),"mismatch");
  const g=fixture(chain);
  g.log.address=eth;
  assert.equal(await g.check(),"mismatch");
});
test("no unfinalized or failed credit",async()=>{
  const f=fixture("ethereum");
  f.block.number="0x100";
  assert.equal(await f.check(),"pending");
  f.receipt.status="0x0";
  assert.equal(await f.check(),"mismatch");
  f.rpc.eth_chainId="0x3";
  await assert.rejects(f.check());
  const tr=fixture("tron");
  tr.tr.receipt.result="REVERT";
  assert.equal(await tr.check(),"mismatch");
});
