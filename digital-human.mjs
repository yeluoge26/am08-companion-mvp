// Original Candy adapter to an isolated Xiaoya-compatible service. No upstream UI,
// personas, avatar media or cloned voice assets are included in this repository.
export function createDigitalHuman({db,fail,id,now,audit,limit,operations,visibleCharacter,community,origin,fetchImpl=fetch,env=process.env}){
 const one=(q,...a)=>db.prepare(q).get(...a),run=(q,...a)=>db.prepare(q).run(...a);
 db.exec(`CREATE TABLE IF NOT EXISTS avatar_calls(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,conversation_id TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL,heartbeat TEXT NOT NULL,rtc TEXT,live_id TEXT,error TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS avatar_single_slot ON avatar_calls((1)) WHERE status IN ('starting','active','ending');
 CREATE TABLE IF NOT EXISTS avatar_speech(call_id TEXT REFERENCES avatar_calls(id) ON DELETE CASCADE,message_id TEXT,PRIMARY KEY(call_id,message_id));`);
 const enabled=()=>env.DIGITAL_HUMAN_ENABLED==='true'&&!!env.DIGITAL_HUMAN_URL&&!!env.DIGITAL_HUMAN_AUTH;
 const capabilities=()=>({available:enabled(),maxSeconds:120,maxConcurrent:1,cameraUploaded:false,mode:'automatic-vad',dailyCalls:5});
 async function upstream(route,body,form){
  if(!enabled())fail(503,'Digital human service is not configured');
  const base=new URL(env.DIGITAL_HUMAN_URL);if(base.protocol!=='https:'&&!(env.NODE_ENV!=='production'&&['127.0.0.1','localhost'].includes(base.hostname)))fail(503,'Digital human service requires HTTPS');
  let r;try{r=await fetchImpl(base.href.replace(/\/$/,'')+route,{method:body!==undefined||form?'POST':'GET',headers:{Authorization:env.DIGITAL_HUMAN_AUTH,...(form?{}:{'Content-Type':'application/json'})},body:form|| (body!==undefined?JSON.stringify(body):undefined),redirect:'error',signal:AbortSignal.timeout(50000)})}catch{fail(502,'Digital human connection failed; please retry later')}
  if(!r.ok)fail(502,`Digital human service unavailable (${r.status})`);
  try{return await r.json()}catch{fail(502,'Invalid digital human service response')}
 }
 function owned(uid,cid){const c=one('SELECT * FROM avatar_calls WHERE id=? AND user_id=?',cid,uid);if(!c)fail(404,'Call not found');return c}
 const starting=new Set(),stopping=new Map(),mutations=new Map(),speechSince=new Map();
 async function mutate(c,route,body){
  const previous=mutations.get(c.id)||Promise.resolve();
  const task=previous.catch(()=>{}).then(()=>{active(c.user_id,c.id);return upstream(route,body)});
  mutations.set(c.id,task);try{return await task}finally{if(mutations.get(c.id)===task)mutations.delete(c.id)}
 }
 async function stop(c){
  if(stopping.has(c.id))return stopping.get(c.id);
  if(starting.has(c.id)){run("UPDATE avatar_calls SET status='ending' WHERE id=?",c.id);return {ended:false,stopping:true}}
  const task=stopNow(c);stopping.set(c.id,task);try{return await task}finally{stopping.delete(c.id)}
 }
 async function stopNow(c){
  if(!['starting','active','ending'].includes(c.status))return {ended:true};
  run("UPDATE avatar_calls SET status='ending' WHERE id=?",c.id);
  try{await mutations.get(c.id)?.catch(()=>{});await upstream('/api/live/stop',{});run("UPDATE avatar_calls SET status='ended',rtc=NULL WHERE id=?",c.id);speechSince.delete(c.id);audit(c.user_id,'call.ended',c.id);return {ended:true}}
  catch(e){run('UPDATE avatar_calls SET error=? WHERE id=?','Stop pending; slot remains locked',c.id);throw e}
 }
 let maintaining=false;
 async function maintenance(){if(maintaining||!enabled())return;maintaining=true;try{const c=one("SELECT * FROM avatar_calls WHERE status IN ('starting','active','ending')");if(c&&(c.status==='ending'||Date.parse(c.expires)<Date.now()||Date.parse(c.heartbeat)<Date.now()-60000))await stop(c)}catch{console.error('Digital human cleanup pending')}finally{maintaining=false}}
 const timer=setInterval(maintenance,15000);timer.unref();
 async function start(user,conversationId,b){
  if(!enabled())fail(503,'Digital human service is not configured');
  if(b.consent!==true)fail(400,'Confirm microphone transcription and digital human processing');
  const conv=one('SELECT * FROM conversations WHERE id=? AND user_id=?',conversationId,user.id);if(!conv)fail(404,'Conversation not found');
  const character=visibleCharacter(conv.character_id,user);if(!operations.access(user.id).allowed)fail(402,'Free message limit reached. Redeem an invitation to continue.');
  limit('call-start:'+user.id,5,3600000);
  const day=now().slice(0,10);if(env.DIGITAL_HUMAN_POOL_MANAGED!=='true'&&(one('SELECT COUNT(*) n FROM avatar_calls WHERE user_id=? AND created>=?',user.id,day).n>=5||one('SELECT COUNT(*) n FROM avatar_calls WHERE created>=?',day).n>=20))fail(429,'Daily digital human call limit reached');
  if(one("SELECT id FROM avatar_calls WHERE status IN ('starting','active','ending')"))fail(409,'Digital human line is busy. Please retry after the current call.');
  const image=new URL(character.image,origin);if(image.origin!==new URL(origin).origin||!image.pathname.startsWith('/assets/'))fail(400,'A local character portrait is required');
  const cid=id(),created=now(),expires=new Date(Date.now()+120000).toISOString();
  run("INSERT INTO avatar_calls VALUES(?,?,?,'starting',?,?,?,NULL,NULL,NULL)",cid,user.id,conv.id,created,expires,created);
  starting.add(cid);
  try{
   const existing=await upstream('/api/live/status');if(existing.active){run("UPDATE avatar_calls SET status='failed',error='Upstream already occupied' WHERE id=?",cid);fail(409,'Digital human line is already occupied')}
   const imageURI=new URL(image.pathname,env.DIGITAL_HUMAN_ASSET_ORIGIN||origin).href;
   const result=await upstream('/api/live/start',{image_uri:imageURI,mode:'managed',managed_provider:'trtc'});
   if(result.avatar_binding?.image_uri!==imageURI||result.avatar_binding?.provider!=='vidu')fail(502,'Renderer character image binding could not be verified');
   if(owned(user.id,cid).status!=='starting')fail(409,'Call cancelled while connecting');
   const rtc=result.rtc;if(!rtc||rtc.provider!=='trtc'||!rtc.token||!rtc.channel_id)fail(502,'Unsupported digital human room');
   run("UPDATE avatar_calls SET status='active',rtc=?,live_id=?,heartbeat=? WHERE id=?",JSON.stringify(rtc),String(result.live_id||''),now(),cid);audit(user.id,'call.started',cid,{characterId:character.id,maxSeconds:120});
   return {id:cid,expires,rtc,cameraUploaded:false};
  }catch(e){starting.delete(cid);const c=owned(user.id,cid);if(c.status!=='failed')await stop(c).catch(()=>{});throw e}finally{starting.delete(cid)}
 }
 const active=(uid,cid)=>{const c=owned(uid,cid);if(c.status!=='active'||Date.parse(c.expires)<=Date.now())fail(409,'Call has ended');return c};
 async function action(user,cid,action,b){
  const c=owned(user.id,cid);
  if(action==='stop')return stop(c);
  active(user.id,cid);
  const conversation=one('SELECT character_id FROM conversations WHERE id=?',c.conversation_id);try{if(!conversation)fail(404,'Conversation not found');visibleCharacter(conversation.character_id,user)}catch(e){await stop(c).catch(()=>{});throw e}
  if(action==='status'){
   run('UPDATE avatar_calls SET heartbeat=? WHERE id=?',now(),cid);
   const s=await upstream('/api/live/status');if(!s.active){await stop(owned(user.id,cid));return {active:false}}
   active(user.id,cid);
   if(c.live_id&&s.live_id&&c.live_id!==s.live_id){run("UPDATE avatar_calls SET status='failed',rtc=NULL WHERE id=?",cid);fail(409,'Digital human session changed')}
   return {active:true,speaking:!!s.speaking,speechFailed:(s.transcripts||[]).some(t=>t.role==='sys'&&t.ts>=(speechSince.get(cid)||Infinity)&&String(t.text).startsWith('开口失败')),expires:c.expires};
  }
  limit('call-action:'+user.id,30,60000);
  if(action==='interrupt'){await mutate(c,'/api/interrupt',{});return {ok:true}}
  if(action==='speak'){
   const m=one("SELECT m.* FROM messages m JOIN chat_runs r ON r.assistant_id=m.id WHERE m.id=? AND m.conversation_id=? AND m.role='assistant' AND r.status IN ('completed','blocked')",String(b.messageId||''),c.conversation_id);
   if(!m||community.blocked('message',m.id))fail(404,'Approved reply not found');
   if(one('SELECT message_id FROM avatar_speech WHERE call_id=? AND message_id=?',cid,m.id))return {duplicate:true};
   run('INSERT INTO avatar_speech VALUES(?,?)',cid,m.id);
   speechSince.set(cid,Date.now()/1000);await mutate(c,'/api/say',{text:m.content});return {accepted:true};
  }
  if(action==='transcribe'){
   limit('call-asr:'+cid,8,120000);
   const mime=String(b.mime||'');if(!['audio/webm','audio/mp4','audio/ogg','audio/wav'].includes(mime))fail(415,'Unsupported recording format');
   if(typeof b.audio!=='string'||b.audio.length>2800000||!(/^[A-Za-z0-9+/]+={0,2}$/).test(b.audio))fail(400,'Invalid recording');
   const bytes=Buffer.from(b.audio,'base64');if(!bytes.length||bytes.length>2097152)fail(413,'Recording exceeds 2 MB');
   const form=new FormData();form.append('file',new Blob([bytes],{type:mime}),'speech.'+mime.split('/')[1]);
   const result=await upstream('/api/call/transcribe',undefined,form);active(user.id,cid);
   return {text:String(result.text||'').slice(0,4000)};
  }
  fail(404,'Unknown call action');
 }
 return {capabilities,start,action,maintenance,hasActive:uid=>!!one("SELECT id FROM avatar_calls WHERE user_id=? AND status IN ('starting','active','ending')",uid),close:()=>clearInterval(timer)};
}
