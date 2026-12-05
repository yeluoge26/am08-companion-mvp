import {randomBytes,createHash} from 'node:crypto';
import {modelConfig,generateReply} from './openai.mjs';
export function createGuestChat({db,fail,now,id,text,json,limit,clientIP,production,operations,safety,publicCharacter,visibleCharacter,management,audit}){
 db.exec(`CREATE TABLE IF NOT EXISTS guest_sessions(id TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,csrf TEXT NOT NULL,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS guest_messages(id TEXT PRIMARY KEY,guest_id TEXT NOT NULL REFERENCES guest_sessions(id) ON DELETE CASCADE,character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,role TEXT NOT NULL,content TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS guest_runs(id TEXT PRIMARY KEY,guest_id TEXT NOT NULL REFERENCES guest_sessions(id) ON DELETE CASCADE,character_id TEXT NOT NULL,request_key TEXT NOT NULL,content TEXT NOT NULL,status TEXT NOT NULL,message_id TEXT,assistant_id TEXT,error TEXT,created TEXT NOT NULL,UNIQUE(guest_id,request_key));
 UPDATE guest_runs SET status='failed',error='Service restarted; please retry.' WHERE status='pending';`);
 const hash=v=>createHash('sha256').update(v).digest('hex'),one=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a);
 const access=g=>({limit:5,used:g.used,remaining:Math.max(0,5-g.used),allowed:g.used<5,guest:true});
 function session(req){const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('guest_sid='))?.slice(10);return token?one('SELECT * FROM guest_sessions WHERE token=? AND expires>?',hash(token),Date.now()):null}
 function visible(cid){const c=visibleCharacter(cid,null);if(c.owner_id)fail(404,'Character not found');return c}
 function safetyCheck(g,cid,content,key,direction){const {c,rules}=safety.evaluate({id:'guest:'+g.id,email:''},content,direction);if(!rules.length)return false;const dedup=hash(JSON.stringify(['guest',g.id,cid,key,direction,c.version,rules.map(r=>r.id)]));run('INSERT OR IGNORE INTO safety_hits(id,user_id,conversation_id,matched,config_version,dedup,created,direction) VALUES(?,NULL,?,?,?,?,?,?)',id(),'guest:'+g.id,JSON.stringify(rules.map(r=>({id:r.id,kind:r.kind,label:r.label,version:r.version,outcome:'blocked'}))),c.version,dedup,now(),direction);return true}
 async function handle(req,res,url,b){const route=url.pathname,method=req.method;let g=session(req);
  if(route==='/api/guest/session'){
   if(method==='GET')return json(res,200,{guest:!!g,csrf:g?.csrf||null,access:g?access(g):{limit:5,used:0,remaining:5,allowed:true,guest:true}});
   if(method==='POST'){if(b.adult!==true)fail(400,'Confirm that you are at least 18');if(!g){limit('guest-start:'+clientIP(req),10,86400000);const token=randomBytes(32).toString('hex'),gid=id(),csrf=randomBytes(24).toString('hex');run('DELETE FROM guest_sessions WHERE expires<? AND id NOT IN (SELECT guest_id FROM guest_runs WHERE status=\'pending\')',Date.now());run('INSERT INTO guest_sessions VALUES(?,?,?,?,0,?)',gid,hash(token),csrf,Date.now()+30*86400000,now());res.setHeader('Set-Cookie',`guest_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${production?'; Secure':''}`);g=one('SELECT * FROM guest_sessions WHERE id=?',gid)}return json(res,201,{guest:true,csrf:g.csrf,access:access(g)})}
   fail(405,'Method not allowed');
  }
  if(!g)fail(401,'Start a guest session first');if(method!=='GET'&&req.headers['x-guest-csrf']!==g.csrf)fail(403,'Invalid guest CSRF token');
  const match=route.match(/^\/api\/guest\/characters\/([^/]+)(\/messages)?$/);if(!match)fail(404,'Not found');const cid=match[1],raw=visible(cid);
  if(method==='GET'&&!match[2])return json(res,200,{character:publicCharacter(raw),messages:all('SELECT id,role,content,created FROM guest_messages WHERE guest_id=? AND character_id=? ORDER BY rowid',g.id,cid),access:access(g)});
  if(method!=='POST'||!match[2])fail(405,'Method not allowed');
  const config=operations.config();if(!config.chatEnabled||!modelConfig().enabled)fail(503,'AI chat is temporarily unavailable');
  const content=text(b.content,4000),key=text(req.headers['idempotency-key'],100),old=one('SELECT * FROM guest_runs WHERE guest_id=? AND request_key=?',g.id,key);
  if(old){if(old.content!==content||old.character_id!==cid)fail(409,'Idempotency conflict');if(old.status==='pending')fail(409,'Reply is pending');return json(res,200,{duplicate:true,assistantMessage:one('SELECT id,role,content FROM guest_messages WHERE id=?',old.assistant_id)||null,replyError:old.error,access:access(g),replyReplaced:old.status==='blocked'})}
  if(g.used>=5)fail(402,'Guest limit reached. Register or sign in to continue.');if(one("SELECT id FROM guest_runs WHERE guest_id=? AND status='pending'",g.id))fail(409,'Reply is pending');limit('guest-messages:'+g.id,20,3600000);limit('guest-ip:'+clientIP(req),60,3600000);
  if(safetyCheck(g,cid,content,key,'input'))fail(422,'Message blocked by safety rules. No quota used.');
  const mid=id(),rid=id();run('INSERT INTO guest_messages VALUES(?,?,?,?,?,?)',mid,g.id,cid,'user',content,now());run("INSERT INTO guest_runs VALUES(?,?,?,?,?,'pending',?,NULL,NULL,?)",rid,g.id,cid,key,content,mid,now());
  const stream=(req.headers.accept||'').includes('text/event-stream'),abort=new AbortController(),close=()=>{if(!res.writableEnded)abort.abort()};res.on('close',close);let timer,blocked=false,accumulated='',assistantMessage=null,replyError=null;
  const emit=(event,data)=>{if(!res.destroyed)res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)};
  if(stream){res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});res.flushHeaders();emit('message',{message:{id:mid,role:'user',content},access:access(g)});timer=setInterval(()=>{if(!res.destroyed)res.write(': heartbeat\n\n')},15000)}
  try{const character=publicCharacter(raw);character.settings.prompt=management.personaPrompt(raw);const history=all('SELECT role,content FROM (SELECT rowid,role,content FROM guest_messages WHERE guest_id=? AND character_id=? ORDER BY rowid DESC LIMIT ?) ORDER BY rowid',g.id,cid,Math.min(12,config.contextMessages));let result;
   const inspect=chunk=>{visible(cid);accumulated+=chunk;if(safetyCheck(g,cid,accumulated,key,'output')){blocked=true;abort.abort();throw Error('Output blocked')}if(stream)emit('delta',{delta:chunk})};
   try{result=await generateReply(character,history,{config,budgetUser:'guest:'+g.id,memory:'',signal:abort.signal,onDelta:inspect})}catch(e){if(!blocked)throw e}
   if(!blocked&&safetyCheck(g,cid,result.content,key,'output'))blocked=true;if(blocked){result={content:config.outputFallback};if(stream)emit('reply_replaced',{content:result.content})}visible(cid);
   const aid=id();db.exec('BEGIN IMMEDIATE');try{run('INSERT INTO guest_messages VALUES(?,?,?,?,?,?)',aid,g.id,cid,'assistant',result.content,now());run('UPDATE guest_runs SET status=?,assistant_id=? WHERE id=?',blocked?'blocked':'completed',aid,rid);if(!blocked)run('UPDATE guest_sessions SET used=used+1 WHERE id=? AND used<5',g.id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}assistantMessage={id:aid,role:'assistant',content:result.content};audit(null,blocked?'guest.reply.blocked':'guest.reply',cid,{guestId:g.id});
  }catch(e){replyError='AI service is temporarily unavailable. No guest quota used.';run("UPDATE guest_runs SET status='failed',error=? WHERE id=? AND status='pending'",replyError,rid);audit(null,'guest.reply.failed',cid,{guestId:g.id})}finally{clearInterval(timer);res.off('close',close)}
  try{visible(cid)}catch{assistantMessage=null;replyError='Content access was revoked'}g=one('SELECT * FROM guest_sessions WHERE id=?',g.id);const result={assistantMessage,replyError,replyReplaced:blocked,access:access(g)};if(!res.destroyed){if(stream){emit(replyError?'error':'done',result);res.end()}else json(res,201,result)}
 }
 return {handle};
}
