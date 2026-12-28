import {createHmac,timingSafeEqual} from 'node:crypto';

export function verifyLaunch(raw,token,time=Date.now()){
 if(!token||typeof raw!=='string'||raw.length>16384)return null;
 const fields=new URLSearchParams(raw),signature=fields.get('hash');
 if(!/^[a-f0-9]{64}$/.test(signature)||new Set(fields.keys()).size!==fields.size)return null;
 fields.delete('hash');fields.sort();
 const key=createHmac('sha256','WebAppData').update(token).digest();
 const expected=createHmac('sha256',key).update([...fields].map(([k,v])=>k+'='+v).join('\n')).digest();
 const age=time/1000-Number(fields.get('auth_date'));
 if(!timingSafeEqual(expected,Buffer.from(signature,'hex'))||!Number.isFinite(age)||age>300||age< -30)return null;
 try{const u=JSON.parse(fields.get('user'));return Number.isSafeInteger(u.id)&&u.id>0&&!u.is_bot?u:null}catch{return null}
}

export function telegram({db,token,origin,create,fail,visibleCharacter,ageAccess,operations,conversation,reply,metrics,community,fetchImpl=fetch}){
 const one=(q,...a)=>db.prepare(q).get(...a),run=(q,...a)=>db.prepare(q).run(...a);
 db.exec('CREATE TABLE IF NOT EXISTS telegram_users(tid TEXT PRIMARY KEY,uid TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,selected TEXT);CREATE TABLE IF NOT EXISTS telegram_cursor(bot TEXT PRIMARY KEY,offset INTEGER)');
 const lookup=tid=>one('SELECT u.id,u.name,u.email,u.role,u.created,t.selected FROM telegram_users t JOIN users u ON u.id=t.uid WHERE t.tid=?',String(tid));
 async function account(person,allow){
  let u=lookup(person.id);
  if(!u&&allow){await create(person);u=lookup(person.id)}
  if(u&&(u.role!=='user'||one("SELECT 1 FROM user_admin WHERE user_id=? AND status='suspended'",u.id)||one('SELECT 1 FROM staff_roles WHERE user_id=?',u.id)))fail(403,'Account unavailable');
  return u;
 }
 async function login(body){
  if(!token)fail(503,'Telegram 机器人尚未配置');
  const person=verifyLaunch(body.initData,token);
  if(!person)fail(401,'Telegram 登录已过期，请重新打开小程序');
  if(body.adult!==true)fail(400,'请先确认年龄');
  return account(person,true);
 }
 const app={text:'打开 AM08 小程序',web_app:{url:origin+'/telegram'}};
 const button=(text,callback_data)=>({text,callback_data});
 async function api(method,body){
  const r=await fetchImpl('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(35000),redirect:'error'});
  if(!r.ok)throw Error('Telegram API '+r.status);
  const data=await r.json();if(!data.ok)throw Error('Telegram rejected request');return data.result;
 }
 async function update(event){
  const cb=event.callback_query,m=cb?.message||event.message,p=cb?.from||m?.from;
  if(!m||m.chat?.type!=='private'||!p||p.is_bot||m.chat.id!==p.id||!Number.isSafeInteger(p.id))return;
  const target=p.id;
  if(cb)await api('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
  const send=(text,rows=[])=>api('sendMessage',{chat_id:target,text,reply_markup:{inline_keyboard:[...rows,[app]]}});
  try{
   const u=await account(p,cb?.data==='adult');
   if(!u)return send('欢迎来到 AM08。仅限年满 18 岁的用户。确认后将创建 Telegram 专属账号，私聊文字会保存到 AM08 并交由 AI 处理。请勿发送敏感信息。',[[button('我已满 18 岁，同意进入','adult')]]);
   metrics.touch(u.id);
   const text=m.text?.trim()||'',cmd=cb?cb.data:text.split(/\s/)[0].split('@')[0];
   const standard=cid=>{const c=visibleCharacter(cid,u);if(c.owner_id||ageAccess.rating(cid).rating!=='standard')fail(404,'Unavailable');return c};
   if(cmd==='/history'){
    if(!u.selected)return send('请先用 /roles 选择角色。');
    const c=standard(u.selected);
    const conv=one('SELECT id FROM conversations WHERE user_id=? AND character_id=?',u.id,c.id);
    if(!conv)return send('暂无记录，请先选择角色开始聊天。');
    const rows=db.prepare("SELECT * FROM messages WHERE conversation_id=? AND role IN ('user','assistant') ORDER BY rowid DESC LIMIT 8").all(conv.id).reverse().map(community.mask);
    const lines=rows.map(row=>(row.role==='user'?'你':c.name.slice(0,40))+'：'+row.content.slice(0,350)+(row.content.length>350?'…':''));
    return send(c.name.slice(0,60)+' · 最近对话\n'+(lines.join('\n\n')||'暂无消息'));
   }
   if(cmd==='/me'){
    const a=operations.access(u.id);
    return send((a.subscribed?'会员':'普通用户')+' · '+(a.unlimited?'不限免费条数':'剩余免费消息 '+a.remaining)+'\n可在小程序查看对话与积分。');
   }
   if(cb&&typeof cmd==='string'&&cmd.startsWith('pick:')){
    const c=standard(cmd.slice(5));const conv=conversation(u,c);
    run('UPDATE telegram_users SET selected=? WHERE uid=?',c.id,u.id);
    const greeting=one("SELECT id,content FROM messages WHERE conversation_id=? AND role='assistant' ORDER BY rowid LIMIT 1",conv.id);
    return send('已选择 '+c.name+'。直接发送文字开始聊天。'+(greeting&&!community.blocked("message",greeting.id)&&!one('SELECT 1 FROM messages WHERE conversation_id=? AND role=?',conv.id,'user')?'\n\n'+greeting.content.slice(0,1800):''),[[button('更换角色','page:0')]]);
   }
   if(cb||['/start','/help','/roles','/search'].includes(cmd)||!u.selected){
    const query=cmd==='/search'?text.split(/\s+/).slice(1).join(' ').toLowerCase():'';
    const page=cb&&/^page:\d+$/.test(cmd)?Number(cmd.slice(5)):0;
    const roles=[];
    for(const c of db.prepare("SELECT c.id,c.name FROM characters c LEFT JOIN character_admin a ON a.character_id=c.id WHERE c.owner_id IS NULL AND COALESCE(a.status,'published')='published' ORDER BY COALESCE(a.rank,0) DESC,c.id").iterate()){
     if(!c.name.toLowerCase().includes(query)||Buffer.byteLength(c.id)>59)continue;
     try{standard(c.id)}catch{continue}
     roles.push(c);if(roles.length>page*6+6)break;
    }
    const rows=roles.slice(page*6,page*6+6).map(c=>[button(c.name.slice(0,45),'pick:'+c.id)]);
    const nav=[];if(page)nav.push(button('上一页','page:'+(page-1)));if(!query&&roles.length>page*6+6)nav.push(button('下一页','page:'+(page+1)));if(nav.length)rows.push(nav);
    return send((rows.length?'选择角色后直接发消息。':'未找到角色，请换个关键词。')+'\n/search 名称  搜索角色\n/roles  更换角色\n/history  最近对话\n/me  查看额度\n机器人只展示普通角色。',rows);
   }
   if(!text||text.startsWith('/'))return send('请发送文字，或用 /roles 选择角色。');
   const c=standard(u.selected),conv=conversation(u,c);
   await api('sendChatAction',{chat_id:target,action:'typing'}).catch(()=>{});
   const result=await reply(u,conv,text,'telegram-'+event.update_id);
   standard(c.id);if(!await account(p,false))return;
   const output=result.assistantMessage?.content;
   if(!output)return send(result.replyError?.includes('AI key')?'AI 服务授权失效，消息已保存，未扣免费额度。服务恢复后可在小程序重试。':'暂时无法生成回复，消息已保存，未扣免费额度。');
   const chars=Array.from(output);for(let i=0;i<chars.length;i+=2000)await send(chars.slice(i,i+2000).join(''));
  }catch(e){
   if(!e.status)throw e;
   return send(({402:'免费额度已用完，请在小程序查看会员和邀请码。',403:'账号或内容暂不可用。',404:'该角色已不可用，请用 /roles 重新选择。',429:'发送过快，请稍后再试。'})[e.status]||'本次消息未能处理，请检查内容或稍后重试。');
  }
 }
 async function poll(){
  if(!token)return;
  const bot=token.split(':')[0];let configured=false;
  for(;;)try{
   if(!configured){
    const info=await api('getWebhookInfo',{});if(info.url){console.error('Telegram webhook already in use; polling disabled');return}
    await api('setChatMenuButton',{menu_button:{type:'web_app',...app}});
    await api('setMyCommands',{commands:[['start','开始使用'],['roles','角色广场'],['search','按名称搜索角色'],['history','当前角色的最近对话'],['me','我的额度'],['help','帮助']].map(([command,description])=>({command,description}))});
    configured=true;
   }
   const offset=one('SELECT offset FROM telegram_cursor WHERE bot=?',bot)?.offset||0;
   const events=await api('getUpdates',{offset,timeout:25,limit:10,allowed_updates:['message','callback_query']});
   for(const e of events){
    if(e.update_id<offset)continue;
    try{await update(e)}catch(err){if(!['Telegram API 403','Telegram API 400'].includes(err.message))throw err}
    run('INSERT OR REPLACE INTO telegram_cursor VALUES(?,?)',bot,e.update_id+1);
   }
  }catch{console.error('Telegram connection failed; retrying');await new Promise(r=>setTimeout(r,10000))}
 }
 return {login,update,poll};
}
