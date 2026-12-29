import {JsonRpcProvider,Contract,Interface,id,getAddress,zeroPadValue,toQuantity} from "ethers";
import {TronWeb} from "tronweb";
import {addressHex} from "./usdt-reader.mjs";
const topic=id("Transfer(address,address,uint256)").slice(2);
const clean=s=>s.toLowerCase().replace(/^0x/,"");
const abi=new Interface(["function decimals() view returns(uint8)"]);
const hex=a=>TronWeb.address.toHex(a).slice(2).toLowerCase();
function logs(receipt,contract,to,tx,time,from){
  return (receipt.logs||receipt.log||[]).flatMap((l,idx)=>
    !l.removed && clean(l.address)===contract && l.topics?.length===3 &&
    clean(l.topics[0])===topic && clean(l.topics[2])===to.padStart(64,"0") &&
    (!from||clean(l.topics[1])===from.padStart(64,"0")) && /^[0-9a-f]{64}$/.test(clean(l.data))
    ?[{tx,idx,raw:String(BigInt("0x"+clean(l.data))),time}]:[]);
}
export async function bscLab(token,local){
  const provider=new JsonRpcProvider(local?"http://127.0.0.1:18545":"https://bsc-testnet-dataseed.bnbchain.org",undefined,{cacheTimeout:-1});
  if(await provider.send("eth_chainId",[])!=="0x61")throw Error("BSC testnet required");
  token=getAddress(token);
  const decimals=Number(await new Contract(token,abi,provider).decimals());
  const meta={token,decimals,network:local?"BSC Local 97":"BSC Testnet 97",
    normalize:a=>{const address=getAddress(a);return {address,hex:addressHex("ethereum",address)};}};
  const block=tag=>provider.send("eth_getBlockByNumber",[tag,false]);
  const head=async()=>Number((await block("finalized")).number);
  let start=await head();
  async function receipt(tx,to,from){
    const r=await provider.send("eth_getTransactionReceipt",["0x"+tx]);
    if(!r||Number(r.blockNumber)>await head())return null;
    const b=await block(r.blockNumber);
    if(r.blockHash!==b.hash||clean(r.transactionHash)!==tx)return null;
    return Number(r.status)===1?logs(r,clean(token),clean(to),tx,Number(b.timestamp)*1000,from&&clean(from)):[];
  }
  return {...meta,start:()=>start,
    async scan(j){
      start=await head();
      const last=Math.min(j.cursor+499,start);
      if(last<j.cursor)return {events:[],cursor:j.cursor,through:0};
      const found=await provider.send("eth_getLogs",[{address:token,fromBlock:toQuantity(j.cursor),toBlock:toQuantity(last),
        topics:["0x"+topic,null,zeroPadValue(j.address,32)]}]);
      const events=[];
      for(const tx of new Set(found.map(l=>clean(l.transactionHash)))){
        const list=await receipt(tx,j.address);
        if(!list)throw Error("Receipt pending");
        events.push(...list);
      }
      return {events,cursor:last+1,through:Number((await block(toQuantity(last))).timestamp)*1000};
    },
    receipt:(tx,address)=>receipt(tx,address),
    balance:async a=>String(await new Contract(token,["function balanceOf(address) view returns(uint256)"],provider).balanceOf(a))
  };
}
const nile="https://nile.trongrid.io";
export async function tronLab(localToken){
  const host=localToken?"http://127.0.0.1:19090":nile;
  const t=new TronWeb({fullHost:host});
  const token=localToken||"TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf";
  t.setAddress(token);
  const contract=await t.contract().at(token);
  const decimals=Number(await (await t.contract().at(token)).decimals().call());
  const meta={token,decimals,network:localToken?"TRON Local":"TRON Nile",normalize:address=>({address,hex:addressHex("tron",address)})};
  const read=async(route,data)=>{
    const r=await fetch(host+route,{signal:AbortSignal.timeout(10000),redirect:"error",
      ...(data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})});
    if(!r.ok)throw Error("Nile unavailable");
    return r.json();
  };
  async function receipt(tx,to,from){
    const r=await read("/walletsolidity/gettransactioninfobyid",{value:tx});
    if(r.id!==tx||!r.blockNumber)return null;
    return r.receipt?.result==="SUCCESS"?logs(r,hex(token),hex(to),tx,r.blockTimeStamp,from&&hex(from)):[];
  }
  const height=async()=>(await read("/walletsolidity/getnowblock",{})).block_header.raw_data.number;
  let start=localToken?await height():0;
  return {...meta,start:()=>start,
    async scan(j){
      if(localToken){
        start=await height();
        const events=[],last=Math.min(start,j.cursor+99);
        for(let num=j.cursor;num<=last;num++){
          const rows=await read("/walletsolidity/gettransactioninfobyblocknum",{num});
          if(!Array.isArray(rows))throw Error("Missing block");
          for(const r of rows)if(r.receipt?.result==="SUCCESS")events.push(...logs(r,hex(token),hex(j.address),r.id,r.blockTimeStamp));
        }
        return {events,cursor:Math.max(last+1,j.cursor),through:Date.now()};
      }
      const events=[],params=new URLSearchParams({only_confirmed:"true",only_to:"true",contract_address:token,
        min_timestamp:String(Date.parse(j.created)),limit:"200",order_by:"block_timestamp,asc"});
      for(let page=0;page<5;page++){
        const list=await read("/v1/accounts/"+j.address+"/transactions/trc20?"+params);
        if(!list.success||!Array.isArray(list.data))throw Error("Nile index unavailable");
        for(const tx of new Set(list.data.map(d=>d.transaction_id))){
          const rows=await receipt(tx,j.address);
          if(!rows)throw Error("Receipt pending");
          events.push(...rows);
        }
        if(!list.meta?.fingerprint)return {events,cursor:0,through:(await read("/walletsolidity/getnowblock",{})).block_header.raw_data.timestamp};
        params.set("fingerprint",list.meta.fingerprint);
      }
      throw Error("Review high-volume account");
    },
    receipt:(tx,address)=>receipt(tx,address),
    balance:async a=>String(await contract.balanceOf(a).call())
  };
}
export async function labWallet(){
  const {AM08_LOCAL_TRE,BSC_TEST_TOKEN}=process.env;
  const nets={tron:await tronLab(AM08_LOCAL_TRE)};
  if(BSC_TEST_TOKEN)nets.bsc=await bscLab(BSC_TEST_TOKEN,!!AM08_LOCAL_TRE);
  for(const n of Object.values(nets))if(!Number.isInteger(n.decimals)||n.decimals<6||n.decimals>18)throw Error("Unsupported token precision");
  return nets;
}
