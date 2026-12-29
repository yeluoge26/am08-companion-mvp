import {createHash} from "node:crypto";
const ETH="0xdac17f958d2ee523a2206206994597c13d831ec7";
const TRON="TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const TRANSFER="ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const sha=b=>createHash("sha256").update(b).digest();
export function addressHex(chain,value){
  if(chain==="ethereum" && /^0x[0-9a-fA-F]{40}$/.test(value) && !/^0x0{40}$/.test(value))return value.slice(2).toLowerCase();
  if(chain!=="tron"||!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value))throw Error("Invalid receiving address");
  let n=0n;
  for(const ch of value)n=n*58n+BigInt("123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".indexOf(ch));
  const bytes=Buffer.from(n.toString(16).padStart(50,"0"),"hex");
  if(bytes.length!==25||bytes[0]!==65||!sha(sha(bytes.subarray(0,21))).subarray(0,4).equals(bytes.subarray(21)))throw Error("Invalid TRON checksum");
  return bytes.subarray(1,21).toString("hex");
}
const clean=v=>String(v).replace(/^0x/i,"").toLowerCase();
function matches(log,contract,to,units){
  return !log.removed && clean(log.address)===clean(contract) && log.topics?.length===3 &&
    clean(log.topics[0])===TRANSFER && clean(log.topics[2])===to.padStart(64,"0") &&
    clean(log.data)===BigInt(units).toString(16).padStart(64,"0");
}
export function createReader(env=process.env,request=fetch){
  const networks={};
  for(const [chain,defaultUrl] of [["tron","https://api.trongrid.io"],["ethereum","https://ethereum-rpc.publicnode.com"]]){
    const prefix="USDT_"+chain.toUpperCase();
    try{
      const url=new URL(env[prefix+"_RPC"]||defaultUrl);
      if(url.protocol!=="https:")throw Error();
      const addresses=(env[prefix+"_ADDRESSES"]||"").split(/[\s,]+/).filter(Boolean);
      const checked=addresses.map(address=>({address,hex:addressHex(chain,address)}));
      if(checked.some(x=>x.hex===addressHex("tron",TRON)||x.hex===clean(ETH)||/^0{40}$/.test(x.hex)))throw Error();
      networks[chain]={addresses:checked,url:url.href.replace(/\/$/,""),status:checked.length?"configured":"unconfigured"};
    }catch{networks[chain]={addresses:[],status:"invalid"};}
  }
  async function read(url,payload,headers={}){
    const r=await request(url,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(payload),signal:AbortSignal.timeout(9000),redirect:"error"});
    if(!r.ok)throw Error("Network unavailable");
    return r.json();
  }
  async function verify(invoice,tx){
    const {chain,address,units}=invoice;
    const to=addressHex(chain,address);
    const {url,addresses}=networks[chain];
    if(!addresses.some(a=>a.hex===to)||!/^([a-f0-9]{64})$/.test(tx))throw Error("Invalid payment reference");
    const validTime=ms=>Number.isSafeInteger(ms)&&ms>=Date.parse(invoice.created)&&ms<=Date.parse(invoice.expires);
    if(chain==="tron"){
      const data=await read(url+"/walletsolidity/gettransactioninfobyid",{value:tx},env.TRONGRID_API_KEY?{"TRON-PRO-API-KEY":env.TRONGRID_API_KEY}:{});
      if(!data.id)return "pending";
      if(clean(data.id)!==tx||!data.blockNumber||data.receipt?.result!=="SUCCESS"||!validTime(data.blockTimeStamp))return "mismatch";
      return data.log?.some(log=>matches(log,addressHex("tron",TRON),to,units))?"confirmed":"mismatch";
    }
    async function rpc(method,params=[]){
      const data=await read(url,{jsonrpc:"2.0",id:1,method,params});
      if(data.error||!("result" in data))throw Error("RPC unavailable");
      return data.result;
    }
    if(await rpc("eth_chainId")!=="0x1")throw Error("Incorrect chain");
    const r=await rpc("eth_getTransactionReceipt",["0x"+tx]);
    if(!r)return "pending";
    if(r.status!=="0x1"||clean(r.transactionHash)!==tx||!r.blockHash||!r.logs?.some(l=>matches(l,ETH,to,units)))return "mismatch";
    const final=await rpc("eth_getBlockByNumber",["finalized",false]);
    if(!final?.number||BigInt(final.number)<BigInt(r.blockNumber))return "pending";
    const block=await rpc("eth_getBlockByNumber",[r.blockNumber,false]);
    if(!block||block.hash!==r.blockHash)return "pending";
    return validTime(Number(block.timestamp)*1000)?"confirmed":"mismatch";
  }
  return {networks,verify};
}
