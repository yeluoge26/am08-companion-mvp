// Audio-only calls deliberately never allocate a renderer or touch the credit ledger.
export function createVoiceCalls({db,id,now,fail,audit,limit,operations,visibleCharacter,community,env=process.env,fetchImpl=fetch}){
 const one=(q,...a)=>db.prepare(q).get(...a),run=(q,...a)=>db.prepare(q).run(...a);
 db.exec(`CREATE TABLE IF NOT EXISTS voice_calls(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,conversation_id TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL,heartbeat TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS voice_user_slot ON voice_calls(user_id) WHERE status='active';`);
 let node;try{node=env.DIGITAL_HUMAN_NODES?JSON.parse(env.DIGITAL_HUMAN_NODES)[0]:{url:env.DIGITAL_HUMAN_URL,auth:env.DIGITAL_HUMAN_AUTH}}catch{}
 const enabled=()=>env.VOICE_CALL_ENABLED!=='false'&&!!node?.url&&!!node?.auth;
 const capabilities=()=>({available:enabled(),mode:'automatic-vad',maxSeconds:120,pricePerSecond:0,chatQuotaApplies:true,cameraUploaded:false});
 const pending=new Map();
 function end(c){run("UPDATE voice_calls SET status='ended' WHERE id=?",c.id);pending.get(c.id)?.abort();if(c.status==='active')audit(c.user_id,'voice-call.ended',c.id);return {active:false,charged:0}}
 function maintenance(){for(const c of db.prepare("SELECT * FROM voice_calls WHERE status='active' AND (expires<=? OR heartbeat<=?)").all(now(),new Date(Date.now()-45000).toISOString()))end(c)}
 const timer=setInterval(maintenance,10000);timer.unref();
 function owned(user,cid){const c=one('SELECT * FROM voice_calls WHERE id=? AND user_id=?',cid,user.id);if(!c)fail(404,'Voice call not found');return c}
 function active(user,cid){const c=owned(user,cid);if(c.status!=='active'||Date.parse(c.expires)<=Date.now()){end(c);fail(409,'Voice call ended')}const conv=one('SELECT * FROM conversations WHERE id=? AND user_id=?',c.conversation_id,user.id);if(!conv){end(c);fail(404,'Conversation not found')}try{visibleCharacter(conv.character_id,user)}catch(e){end(c);throw e}return c}
 async function upstream(c,route,body,form){
  if(!enabled())fail(503,'Voice service unavailable');if(pending.has(c.id))fail(409,'Voice request already in progress');
  const base=new URL(node.url);if(base.protocol!=='https:'&&!(env.NODE_ENV!=='production'&&['127.0.0.1','localhost'].includes(base.hostname)))fail(503,'Voice service requires HTTPS');
  const controller=new AbortController();pending.set(c.id,controller);
  try{const response=await fetchImpl(base.href.replace(/\/$/,'')+route,{method:'POST',headers:{Authorization:node.auth,...(form?{}:{'Content-Type':'application/json'})},body:form||JSON.stringify(body),redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])});if(!response.ok)fail(502,'Voice provider unavailable');
   const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>12000000){controller.abort();fail(502,'Voice response too large')}chunks.push(chunk)}return {bytes:Buffer.concat(chunks),mime:response.headers.get('content-type')||''};
  }catch(e){if(e.status)throw e;fail(502,'Voice request failed; please retry')}finally{pending.delete(c.id)}
 }
 async function start(user,conversationId,b){
  if(!enabled())fail(503,'Voice service unavailable');if(b.consent!==true)fail(400,'Confirm microphone transcription and speech synthesis');
  const conv=one('SELECT * FROM conversations WHERE id=? AND user_id=?',conversationId,user.id);if(!conv)fail(404,'Conversation not found');visibleCharacter(conv.character_id,user);
  if(!operations.access(user.id).allowed)fail(402,'Chat quota exhausted');limit('voice-start:'+user.id,10,3600000);maintenance();
  if(one("SELECT id FROM voice_calls WHERE user_id=? AND status='active'",user.id))fail(409,'End your current voice call first');
  if(one("SELECT COUNT(*) n FROM voice_calls WHERE status='active'").n>=4)fail(429,'Voice service busy; please retry');
  const cid=id(),created=now(),expires=new Date(Date.now()+120000).toISOString();run("INSERT INTO voice_calls VALUES(?,?,?,'active',?,?,?)",cid,user.id,conv.id,created,expires,created);audit(user.id,'voice-call.started',cid,{characterId:conv.character_id});return {id:cid,active:true,expires,serverTime:now(),pricePerSecond:0};
 }
 async function action(user,cid,action,b={}){
  if(action==='stop')return end(owned(user,cid));const c=active(user,cid);
  if(action==='status'){run('UPDATE voice_calls SET heartbeat=? WHERE id=?',now(),cid);return {active:true,expires:c.expires,serverTime:now()}}
  limit('voice-action:'+user.id,20,120000);
  if(action==='transcribe'){
   if(!operations.access(user.id).allowed)fail(402,'Chat quota exhausted');
   if(!['audio/webm','audio/mp4','audio/ogg','audio/wav'].includes(b.mime))fail(415,'Unsupported recording format');
   if(typeof b.audio!=='string'||b.audio.length>2800000||!(/^[A-Za-z0-9+/]+={0,2}$/).test(b.audio))fail(400,'Invalid recording');
   const bytes=Buffer.from(b.audio,'base64');if(!bytes.length||bytes.length>2097152)fail(413,'Recording exceeds 2 MB');
   const form=new FormData();form.append('file',new Blob([bytes],{type:b.mime}),'speech.'+b.mime.split('/')[1]);const result=await upstream(c,'/api/call/transcribe',null,form);active(user,cid);
   let parsed;try{parsed=JSON.parse(result.bytes.toString())}catch{fail(502,'Invalid transcription response')}return {text:String(parsed.text||'').slice(0,4000)};
  }
  if(action==='speak'){
   const approved=()=>one("SELECT m.* FROM messages m JOIN chat_runs r ON r.assistant_id=m.id WHERE m.id=? AND m.conversation_id=? AND m.role='assistant' AND r.status IN ('completed','blocked')",String(b.messageId||''),c.conversation_id);
   const m=approved();if(!m||community.blocked('message',m.id))fail(404,'Approved reply not found');if(m.content.length>4000)fail(400,'Reply too long for speech');
   limit('voice-speech:'+cid,8,120000);const result=await upstream(c,'/api/tts/preview',{text:m.content});active(user,cid);
   if(!approved()||community.blocked('message',m.id))fail(404,'Reply no longer available');
   if(result.bytes.toString('ascii',0,4)!=='RIFF'||result.bytes.toString('ascii',8,12)!=='WAVE')fail(502,'Invalid speech audio');
   return {audio:result.bytes.toString('base64'),mime:'audio/wav'};
  }
  fail(404,'Unknown voice action');
 }
 return {capabilities,start,action,maintenance,hasActive:uid=>!!one("SELECT id FROM voice_calls WHERE user_id=? AND status='active'",uid),close(){clearInterval(timer);for(const controller of pending.values())controller.abort()}};
}
