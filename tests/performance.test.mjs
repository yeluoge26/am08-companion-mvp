import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPerformance,delivery} from '../performance.mjs';

const req={socket:{remoteAddress:'127.0.0.1'},headers:{'x-real-ip':'192.0.2.1','cf-ipcountry':'VN','cf-ray':'12345678abcd1234-SIN'}};
test('geography requires the configured gateway and a Cloudflare edge',()=>{
 const unknown={country:'ZZ',edge:'UNK'};
 assert.deepEqual(delivery(req,'192.0.2.1'),{country:'VN',edge:'SIN'});
 assert.deepEqual(delivery(req,'192.0.2.2'),unknown);
 assert.deepEqual(delivery({...req,socket:{remoteAddress:'192.0.2.1'}},'192.0.2.1'),unknown);
 assert.deepEqual(delivery({...req,headers:{...req.headers,'cf-ray':''}},'192.0.2.1'),unknown);
});
test('timings aggregate without identifiers, reject bad batches and expire',()=>{
 const db=new DatabaseSync(':memory:');
 let day='2026-01-01';
 const app=createPerformance({db,now:()=>day,transaction:f=>f(),fail:code=>{throw Error(String(code))}});
 const samples=[['home','screen',988],['home','screen',1000],['chat','first',1042],['other','api',150]];
 app.record(req,{samples});
 const range={from:day,to:day};
 assert.deepEqual(app.report(range).find(x=>x.metric==='screen').bins,[[1000,2]]);
 for(const body of [{country:'KR',samples},{samples:[...samples,['other','first',2]]},{samples:Array(25).fill(samples[0])},{samples:[['home','api',123456]]}]){
  assert.throws(()=>app.record(req,body),/400/);
 }
 assert.equal(app.report(range).length,3);
 day='2026-04-04';app.record(req,{samples});
 assert.equal(app.report(range).length,0);
 db.close();
});

import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';

test('one visible first text, decoded first screen and API timings with no URLs or messages',async()=>{
 const handlers={},window={},sent=[];
 let clock=100,observe;
 const img={getBoundingClientRect:()=>({width:100,top:0,bottom:200}),decode:async()=>{},isConnected:true};
 const context={window,document:{hidden:false,querySelector:s=>s.startsWith('meta')?{content:'server'}:null,
   querySelectorAll:()=>[img],addEventListener:(k,f)=>handlers[k]=f},
  location:{hash:'#home',origin:'https://am08.one'},navigator:{},innerHeight:844,
  performance:{now:()=>clock},URL,requestAnimationFrame:f=>f(),setTimeout:()=>1,clearTimeout(){},
  addEventListener:(k,f)=>handlers[k]=f,fetch:async(path,opts)=>sent.push([path,opts]),
  PerformanceObserver:class{constructor(f){observe=f}observe(){}}};
 window.PerformanceObserver=context.PerformanceObserver;
 runInNewContext(readFileSync(new URL('../public/performance.js',import.meta.url),'utf8'),context);
 await window.AM08Timing.ready();
 observe({getEntries:()=>['/api/me?x=abc','/api/performance','/api/conversations/1/messages'].map(path=>({initiatorType:'fetch',name:context.location.origin+path,duration:81}))});
 context.location.hash='#guest/test';handlers.hashchange();
 const first=window.AM08Timing.startReply();
 first(' ');clock=575;first('hello');clock=600;first('again');
 handlers.pagehide();
 assert.equal(sent.length,1);
 assert.equal(sent[0][1].credentials,'omit');
 assert.deepEqual(JSON.parse(sent[0][1].body),{samples:[['home','screen',100],['home','api',81],['chat','first',475]]});
});
