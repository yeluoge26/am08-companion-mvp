import {createDigitalHuman} from './digital-human.mjs';

// Each legacy renderer owns independent tables and an independent remote process.
// The coordinator owns queueing, credit reservations, readiness and reconciliation.
export function createCallPool(deps){
 const {db,transaction,fail,now,id,audit,economy,visibleCharacter}=deps,env=deps.env||process.env;
 const one=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
 createDigitalHuman(deps).close(); // Preserve old history/export schema during migration.
 db.exec(`CREATE TABLE IF NOT EXISTS call_pool_config(id INTEGER PRIMARY KEY CHECK(id=1),value TEXT NOT NULL,version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS call_requests(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE SET NULL,conversation_id TEXT NOT NULL,request_key TEXT NOT NULL,status TEXT NOT NULL,node_id INTEGER,engine_id TEXT,created TEXT NOT NULL,expires TEXT,ready_at TEXT,last_seen TEXT NOT NULL,seconds INTEGER NOT NULL,price INTEGER NOT NULL,hold_id TEXT NOT NULL,charged INTEGER NOT NULL DEFAULT 0,provider_reserved INTEGER NOT NULL,provider_estimated INTEGER NOT NULL DEFAULT 0,provider_started TEXT,media_deadline TEXT,finished TEXT,reason TEXT,UNIQUE(user_id,request_key));
 CREATE UNIQUE INDEX IF NOT EXISTS call_user_slot ON call_requests(user_id) WHERE status IN ('queued','starting','active','ending');
 CREATE UNIQUE INDEX IF NOT EXISTS call_node_slot ON call_requests(node_id) WHERE status IN ('starting','active','ending');`);
 if(!all('PRAGMA table_info(call_requests)').some(c=>c.name==='stop_at'))db.exec('ALTER TABLE call_requests ADD COLUMN stop_at TEXT');
 run('INSERT OR IGNORE INTO call_pool_config VALUES(1,?,1)',JSON.stringify({enabled:false,capacity:2,maxSeconds:120,maxQueue:8,queueSeconds:60,dailyCalls:5,dailySeconds:2400,estimatedUsdPerMinute:null,dailyBudgetUsd:10}));
 let definitions=[];try{definitions=env.DIGITAL_HUMAN_NODES?JSON.parse(env.DIGITAL_HUMAN_NODES):env.DIGITAL_HUMAN_URL?[{url:env.DIGITAL_HUMAN_URL,auth:env.DIGITAL_HUMAN_AUTH}]:[]}catch{throw Error('Invalid DIGITAL_HUMAN_NODES')}
 if(!Array.isArray(definitions)||definitions.length>8||definitions.some(n=>!n.url||!n.auth)||new Set(definitions.map(n=>n.url)).size!==definitions.length)throw Error('Invalid or duplicate renderer nodes');
 db.exec('CREATE TABLE IF NOT EXISTS call_pool_nodes(node_id INTEGER PRIMARY KEY,url TEXT NOT NULL)');
 const nodes=definitions.map((n,index)=>{
  const old=one('SELECT url FROM call_pool_nodes WHERE node_id=?',index);
  if(old&&old.url!==n.url&&one("SELECT 1 FROM call_requests WHERE node_id=? AND status IN ('starting','active','ending')",index))throw Error('Cannot reorder or replace occupied renderer nodes');
  run('INSERT INTO call_pool_nodes VALUES(?,?) ON CONFLICT(node_id) DO UPDATE SET url=excluded.url',index,n.url);
  const names={avatar_calls:`dh_n${index}_calls`,avatar_speech:`dh_n${index}_speech`,avatar_single_slot:`dh_n${index}_slot`};
  const sql=s=>s.replace(/\b(avatar_calls|avatar_speech|avatar_single_slot)\b/g,m=>names[m]);
  const isolated={exec:s=>db.exec(sql(s)),prepare:s=>db.prepare(sql(s))};
  return {index,cooldown:0,table:names.avatar_calls,engine:createDigitalHuman({...deps,db:isolated,env:{...env,DIGITAL_HUMAN_ENABLED:'true',DIGITAL_HUMAN_POOL_MANAGED:'true',DIGITAL_HUMAN_URL:n.url,DIGITAL_HUMAN_AUTH:n.auth}})};
 });
 // Reconcile persisted leases before admitting new work after a process restart.
 for(const c of all("SELECT * FROM call_requests WHERE status IN ('starting','active','ending') AND finished IS NULL")){
  const node=nodes[c.node_id];if(!node)throw Error('Restore configured renderer nodes before recovering active calls');
  const engine=c.engine_id?{id:c.engine_id}:one(`SELECT id FROM ${node.table} WHERE user_id=? AND conversation_id=? ORDER BY created DESC LIMIT 1`,c.user_id,c.conversation_id);
  run("UPDATE call_requests SET status='ending',engine_id=?,reason='server_restart',stop_at=COALESCE(stop_at,last_seen) WHERE id=?",engine?.id||null,c.id);
 }
 const config=()=>{const r=one('SELECT * FROM call_pool_config WHERE id=1');return {...JSON.parse(r.value),version:r.version,nodeCount:nodes.length}};
 const rule=()=>one("SELECT * FROM pricing_rules WHERE action='call_second'");
 function capabilities(){const c=config(),r=rule();return {available:!!(c.enabled&&nodes.length&&c.estimatedUsdPerMinute>0&&r?.active),maxSeconds:c.maxSeconds,maxConcurrent:Math.min(c.capacity,nodes.length),cameraUploaded:false,mode:'automatic-vad',dailyCalls:c.dailyCalls,pricePerSecond:r?.cost||2,maxQueue:c.maxQueue,queueSeconds:c.queueSeconds,budgetConfigured:c.estimatedUsdPerMinute>0}}
 function saveConfig(actor,b){const old=config();if(b.version!==old.version)fail(409,'Call configuration changed');const c={...old,...b};delete c.version;delete c.nodeCount;delete c.reason;
  for(const [key,min,max] of [['capacity',1,8],['maxSeconds',10,120],['maxQueue',0,30],['queueSeconds',10,120],['dailyCalls',1,20],['dailySeconds',60,86400]])if(!Number.isInteger(c[key])||c[key]<min||c[key]>max)fail(400,'Invalid '+key);
  if(typeof c.enabled!=='boolean'||!(c.dailyBudgetUsd>0&&c.dailyBudgetUsd<=10000)||c.estimatedUsdPerMinute!==null&&!(c.estimatedUsdPerMinute>0&&c.estimatedUsdPerMinute<=1000)||c.enabled&&(!nodes.length||!c.estimatedUsdPerMinute))fail(400,'Configure renderer cost and capacity before enabling calls');
  const reason=deps.text(b.reason,500);transaction(()=>{if(config().version!==b.version)fail(409,'Call configuration changed');run('UPDATE call_pool_config SET value=?,version=version+1 WHERE id=1',JSON.stringify(c));audit(actor,'call-pool.configured','pool',{...c,reason})});return config();
 }
 function owned(uid,cid){const c=one('SELECT * FROM call_requests WHERE id=? AND user_id=?',cid,uid);if(!c)fail(404,'Call not found');return c}
 const terminal=c=>['ended','failed','cancelled'].includes(c.status);
 function view(c){const position=c.status==='queued'?one("SELECT COUNT(*) n FROM call_requests WHERE status='queued' AND rowid<=(SELECT rowid FROM call_requests WHERE id=?)",c.id).n:0;let rtc;if(c.status==='active'&&c.engine_id){const e=one(`SELECT rtc FROM ${nodes[c.node_id].table} WHERE id=?`,c.engine_id);rtc=e?.rtc?JSON.parse(e.rtc):undefined}return {id:c.id,status:c.status,active:c.status==='active',queuePosition:position,expires:c.expires,rtc,pricePerSecond:c.price,reserved:c.seconds*c.price,charged:c.charged,maxSeconds:c.seconds,ready:!!c.ready_at,readyAt:c.ready_at,serverTime:now(),cameraUploaded:false}}
 function finish(c,status='ended',reason='hangup'){
  if(terminal(c))return view(c);
  const end=Math.min(Date.parse(c.stop_at)||Date.now(),reason==='heartbeat_lost'||reason==='server_restart'?Date.parse(c.last_seen):Date.now(),Date.parse(c.expires)||Date.now());
  const seconds=c.ready_at?Math.max(0,Math.min(c.seconds,Math.floor((end-Date.parse(c.ready_at))/1000))):0;
  // A provider start can incur fees even if the customer never connects. Keep its
  // conservative reservation as an estimate until supplier reconciliation exists.
  if(!c.finished)run("UPDATE call_requests SET status='ending',charged=?,provider_estimated=?,finished=?,reason=? WHERE id=?",seconds*c.price,c.provider_started?c.provider_reserved:0,now(),reason,c.id);
  c=one('SELECT * FROM call_requests WHERE id=?',c.id);economy.settle(c.hold_id,c.charged);
  run('UPDATE call_requests SET status=? WHERE id=?',status,c.id);
  audit(c.user_id,'call.settled',c.id,{seconds:c.charged/c.price,price:c.price,charged:c.charged,reason});return view(one('SELECT * FROM call_requests WHERE id=?',c.id));
 }
 const stopping=new Map();let dispatching=false;
 async function stop(c,reason='hangup'){
  if(terminal(c))return view(c);if(stopping.has(c.id))return stopping.get(c.id);
  if(c.status==='queued')return finish(c,'cancelled',reason);
  run("UPDATE call_requests SET status='ending',reason=?,stop_at=COALESCE(stop_at,?) WHERE id=?",reason,now(),c.id);
  if(!c.engine_id){if(c.reason==='server_restart')return finish(one('SELECT * FROM call_requests WHERE id=?',c.id),'failed','server_restart');return {id:c.id,status:'ending'};}
  const task=(async()=>{const result=await nodes[c.node_id].engine.action({id:c.user_id},c.engine_id,'stop',{});if(result.stopping)return {id:c.id,status:'ending'};return finish(one('SELECT * FROM call_requests WHERE id=?',c.id),'ended',reason)})();
  stopping.set(c.id,task);try{return await task}finally{stopping.delete(c.id)}
 }
 async function dispatch(){if(dispatching)return;dispatching=true;try{const cfg=config();if(!capabilities().available)return;const tasks=[];
  for(const node of nodes.slice(0,cfg.capacity)){
   if(node.cooldown>Date.now()||one("SELECT 1 FROM call_requests WHERE node_id=? AND status IN ('starting','active','ending')",node.index))continue;
   const c=one("SELECT * FROM call_requests WHERE status='queued' AND finished IS NULL ORDER BY rowid LIMIT 1");if(!c)break;
   run("UPDATE call_requests SET status='starting',node_id=?,provider_started=? WHERE id=?",node.index,now(),c.id);
   tasks.push((async()=>{try{const user=one('SELECT id FROM users WHERE id=?',c.user_id);if(!user)throw Error('Account removed');const r=await node.engine.start(user,c.conversation_id,{consent:true});run('UPDATE call_requests SET engine_id=?,expires=? WHERE id=?',r.id,r.expires,c.id);const current=owned(c.user_id,c.id);if(current.status==='ending'){await stop(current,current.reason);return}run("UPDATE call_requests SET status='active',last_seen=?,media_deadline=? WHERE id=?",now(),new Date(Date.now()+10000).toISOString(),c.id)}catch{node.cooldown=Date.now()+30000;const live=one(`SELECT id FROM ${node.table} WHERE user_id=? AND status IN ('starting','active','ending')`,c.user_id);if(live){run("UPDATE call_requests SET engine_id=?,status='ending',reason='startup_failed' WHERE id=?",live.id,c.id)}else finish(owned(c.user_id,c.id),'failed','startup_failed')}})());
  }await Promise.allSettled(tasks);
 }finally{dispatching=false}}
 async function start(user,conversationId,b){
  const cap=capabilities(),cfg=config();if(!cap.available)fail(503,'Digital human budget or renderer is not configured');if(b.consent!==true||b.acceptPrice!==cap.pricePerSecond)fail(400,'Confirm the displayed per-second price');
  const key=deps.text(b.requestKey,100),previous=one('SELECT * FROM call_requests WHERE user_id=? AND request_key=?',user.id,key);if(previous){if(previous.conversation_id!==conversationId||previous.seconds!==b.maxSeconds)fail(409,'Idempotency conflict');return view(previous)}
  if(!Number.isInteger(b.maxSeconds)||b.maxSeconds<10||b.maxSeconds>cfg.maxSeconds)fail(400,'Invalid call duration');
  const conv=one('SELECT * FROM conversations WHERE id=? AND user_id=?',conversationId,user.id);if(!conv)fail(404,'Conversation not found');visibleCharacter(conv.character_id,user);
  if(!deps.operations.access(user.id).allowed)fail(402,'Chat access required');deps.limit('pool-start:'+user.id,10,3600000);
  if(one("SELECT 1 FROM call_requests WHERE user_id=? AND status IN ('queued','starting','active','ending')",user.id))fail(409,'You already have an active or queued call');
  if(one("SELECT COUNT(*) n FROM call_requests WHERE status='queued'").n>=cfg.maxQueue+Math.max(0,cap.maxConcurrent-one("SELECT COUNT(*) n FROM call_requests WHERE status IN ('starting','active','ending')").n))fail(429,'Call queue is full');
  const day=now().slice(0,10),usage=one("SELECT COALESCE(SUM(CASE WHEN finished IS NULL THEN provider_reserved ELSE provider_estimated END),0) cost,COALESCE(SUM(CASE WHEN status='cancelled' THEN 0 ELSE seconds END),0) seconds FROM call_requests WHERE created>=?",day),budget=Math.ceil((b.maxSeconds+60)*cfg.estimatedUsdPerMinute/60*1000000);
  if(one('SELECT COUNT(*) n FROM call_requests WHERE user_id=? AND created>=?',user.id,day).n>=cfg.dailyCalls)fail(429,'Daily call limit reached');
  if(usage.cost+budget>cfg.dailyBudgetUsd*1000000||usage.seconds+b.maxSeconds>cfg.dailySeconds)fail(429,'Platform daily call budget reached');
  const hold=economy.reserve(user.id,'call_second','call:'+key,b.maxSeconds),cid=id();
  if(hold.status!=='held')fail(409,'Use a new call request after an expired reservation');
  try{run("INSERT INTO call_requests(id,user_id,conversation_id,request_key,status,created,last_seen,seconds,price,hold_id,provider_reserved) VALUES(?,?,?,?,'queued',?,?,?,?,?,?)",cid,user.id,conversationId,key,now(),now(),b.maxSeconds,cap.pricePerSecond,hold.id,budget)}catch(e){economy.release(hold.id);throw e}
  void dispatch();return view(owned(user.id,cid));
 }
 async function action(user,cid,verb,b={}){let c=owned(user.id,cid);if(verb==='stop')return stop(c);if(terminal(c))return view(c);
  const conv=one('SELECT character_id FROM conversations WHERE id=?',c.conversation_id);try{if(!conv)fail(404,'Conversation not found');visibleCharacter(conv.character_id,user)}catch(e){await stop(c,'access_revoked').catch(()=>{});throw e}
  if(verb==='status'){run('UPDATE call_requests SET last_seen=? WHERE id=?',now(),cid);if(c.status==='active'){try{const s=await nodes[c.node_id].engine.action(user,c.engine_id,'status',{});if(!s.active){finish(c,'ended','renderer_ended');return view(owned(user.id,cid))}return {...view(c),speaking:s.speaking,speechFailed:s.speechFailed}}catch{await stop(c,'renderer_failed').catch(()=>{});return view(owned(user.id,cid))}}void dispatch();return view(c)}
  if(c.status!=='active')fail(409,'Wait until the call connects');
  if(verb==='ready'){const s=await nodes[c.node_id].engine.action(user,c.engine_id,'status',{});if(!s.active)fail(409,'Renderer is not active');c=owned(user.id,cid);if(c.status!=='active')fail(409,'Call has ended');if(!c.ready_at)run('UPDATE call_requests SET ready_at=?,last_seen=?,expires=? WHERE id=?',now(),now(),new Date(Math.min(Date.parse(c.expires),Date.now()+c.seconds*1000)).toISOString(),cid);return view(owned(user.id,cid))}
  if(!c.ready_at)fail(409,'Confirm media readiness first');return nodes[c.node_id].engine.action(user,c.engine_id,verb,b);
 }
 let maintaining=false;async function maintenance(){if(maintaining)return;maintaining=true;try{for(const c of all("SELECT * FROM call_requests WHERE status IN ('queued','starting','active','ending')")){if(c.finished){finish(c,c.reason==='startup_failed'?'failed':'ended',c.reason);continue}const cfg=config();let reason;if(!cfg.enabled)reason='disabled';else if(c.status==='ending')reason=c.reason||'cleanup';else if(c.status==='queued'&&Date.now()-Date.parse(c.created)>cfg.queueSeconds*1000)reason='queue_timeout';else if(c.status==='active'&&(!c.ready_at&&Date.parse(c.media_deadline)<=Date.now()||c.expires&&Date.parse(c.expires)<=Date.now()))reason='expired';else if(c.status!=='starting'&&Date.now()-Date.parse(c.last_seen)>15000)reason='heartbeat_lost';if(reason)await stop(c,reason).catch(()=>{});
  }await dispatch()}finally{maintaining=false}}
 const timer=setInterval(()=>{void maintenance().catch(()=>console.error('Call pool reconciliation pending'))},3000);timer.unref();
 function report(){return {config:config(),capabilities:capabilities(),calls:all('SELECT id,user_id,status,node_id,created,ready_at,finished,seconds,price,charged,provider_estimated,reason FROM call_requests ORDER BY rowid DESC LIMIT 100'),nodes:nodes.map(n=>({id:n.index,coolingDown:n.cooldown>Date.now(),occupied:!!one("SELECT 1 FROM call_requests WHERE node_id=? AND status IN ('starting','active','ending')",n.index)}))}}
 return {capabilities,start,action,maintenance,config,saveConfig,report,hasActive:uid=>!!one("SELECT 1 FROM call_requests WHERE user_id=? AND status IN ('queued','starting','active','ending')",uid),close(){clearInterval(timer);for(const n of nodes)n.engine.close()}};
}
