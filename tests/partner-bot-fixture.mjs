// Local fixture for partner-flow.py. Never talk to Telegram with test credentials.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const {DATA_DIR,TELEGRAM_BOT_TOKEN,HOST}=process.env;
if(HOST!=='127.0.0.1'||TELEGRAM_BOT_TOKEN!=='1234:test-only')throw Error('Test environment only');
const inbox=join(DATA_DIR,'updates.json');
globalThis.fetch=async (url,options)=>{
 if(!String(url).startsWith('https://api.telegram.org/bot1234:test-only/'))throw Error('Unexpected external request');
 const method=String(url).split('/').at(-1),body=JSON.parse(options.body);
 let result={};
 if(method==='getUpdates'){
  await sleep(50);
  result=existsSync(inbox)?JSON.parse(readFileSync(inbox,'utf8')).filter(x=>x.update_id>=body.offset):[];
 }
 if(method==='sendMessage')writeFileSync(join(DATA_DIR,'reply-'+body.chat_id+'.json'),JSON.stringify(body));
 return Response.json({ok:true,result});
};
