// Only imported in the isolated browser suite.
if(process.env.HOST!=="127.0.0.1" || !process.env.DATA_DIR) throw Error("Disposable environment required");
const old=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  if(url!=="https://test.invalid")return old(url,options);
  const {method,params}=JSON.parse(options.body);
  const result={
    eth_chainId:"0x1",
    eth_getBlockByNumber:{number:"0x50",hash:"0xabc",timestamp:"0x"+Math.ceil(Date.now()/1000).toString(16)},
    eth_getTransactionReceipt:{status:"0x1",transactionHash:params[0],blockNumber:"0x50",blockHash:"0xabc",
      logs:[{address:"0xdac17f958d2ee523a2206206994597c13d831ec7",topics:[
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","0x"+"1".repeat(64),"0x"+"0".repeat(24)+"42".repeat(20)
      ],data:"0x"+(2990000).toString(16).padStart(64,"0")}]}
  }[method];
  return Response.json({result});
};
