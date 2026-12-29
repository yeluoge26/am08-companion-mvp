import {createRequire} from "node:module";
const labRequire=createRequire(new URL("../data/chain-lab/package.json",import.meta.url));
const ganache=labRequire("ganache"),solc=labRequire("solc");
import {TronWeb} from 'tronweb';
import {JsonRpcProvider,ContractFactory} from 'ethers';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
const source=`pragma solidity >=0.8.0;
contract Test {
 uint8 public constant decimals=DECIMALS;
 mapping(address=>uint) public balanceOf;
 event Transfer(address indexed from,address indexed to,uint256 value);
 constructor(){balanceOf[msg.sender]=100000*10**uint(decimals);}
 function transfer(address to,uint256 amount) public returns(bool){
 require(balanceOf[msg.sender]>=amount);balanceOf[msg.sender]-=amount;balanceOf[to]+=amount;
 emit Transfer(msg.sender,to,amount);return true;}
}`;
function compile(d){
 const input={language:"Solidity",sources:{"t.sol":{content:source.replace("DECIMALS",d)}},settings:{evmVersion:"istanbul",outputSelection:{"*":{"*":["abi","evm.bytecode"]}}}};
 const out=JSON.parse(solc.compile(JSON.stringify(input)));if(!out.contracts)throw Error(out.errors[0].formattedMessage);const c=out.contracts['t.sol'].Test;
 return {abi:c.abi,bytecode:c.evm.bytecode.object};
}
const host="http://127.0.0.1:19090";
// Only the disposable local TRE payer signs. Never forward its credentials to the app.
const accounts=await fetch(host+'/admin/accounts',{redirect:"error"});
if(!accounts.ok)throw Error("Local TRON fixture unavailable");
const t=new TronWeb({fullHost:host,privateKey:(await accounts.text()).match(/[a-f0-9]{64}/i)[0]});

const dir=fs.mkdtempSync("data/chain-lab/local-")+"/";
const chain=ganache.server({logging:{quiet:true},chain:{chainId:97},wallet:{totalAccounts:1,defaultBalance:50}});
await chain.listen(18545,'127.0.0.1');
const p=new JsonRpcProvider("http://127.0.0.1:18545",undefined,{cacheTimeout:-1});
const w=await p.getSigner(0);
const {abi,bytecode}=compile(18);
const b=await new ContractFactory(abi,bytecode,w).deploy();
await b.waitForDeployment();
const tr=await t.contract().new({...compile(6),feeLimit:500000000,callValue:0});
const addr=t.address.fromHex(tr.address);
console.log('local contracts',addr,b.target);
const pool=Array.from({length:5},()=>"0x"+randomBytes(20).toString("hex"));
const pools={bsc:pool,tron:pool.map(a=>t.address.fromHex("41"+a.slice(2)))};
const env={...process.env,POOLS:JSON.stringify(pools),AM08_LOCAL_TRE:addr,BSC_TEST_TOKEN:b.target,AM08_CHAIN_LAB:"1",HOST:"127.0.0.1",PORT:"18778",PUBLIC_ORIGIN:"http://127.0.0.1:18778",DATA_DIR:dir+"sandbox",ADMIN_EMAIL:"test@example.test",ADMIN_PASSWORD:randomBytes(24).toString("base64url")+"Az1!",TELEGRAM_POLLING:"false"};
const server=spawn(process.execPath,["server.mjs"],{env,stdio:"inherit"});
try{
 const ui=spawn('python',['-u','tests/local-chain-ui.py'],{env,stdio:['pipe','pipe','inherit']});
 const {createInterface}=await import("node:readline");
 for await(const line of createInterface({input:ui.stdout})){
   const msg=line.toString().trim();console.log(msg);
   if(msg.startsWith('send ')){
     const [,chain,to,amount]=msg.split(' ');
     const hash=chain==="tron"?await tr.transfer(to,amount).send({feeLimit:100000000}):
       (await (await b.transfer(to,BigInt(amount)*10n**12n)).wait()).hash;
     ui.stdin.write(hash.replace(/^0x/,"")+"\n");
   }
 }
 process.exitCode=ui.exitCode??await new Promise(r=>ui.once('exit',r));
}finally{server.kill();await chain.close();}
