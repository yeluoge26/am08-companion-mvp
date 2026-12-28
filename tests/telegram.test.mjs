import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {telegram,verifyLaunch} from '../telegram.mjs';
const token='1234:test-only';
function launch(ts=Math.floor(Date.now()/1000),id=12){
 const raw=new URLSearchParams({user:JSON.stringify({id,first_name:'小明'}),auth_date:String(ts)});
 const secret=createHmac('sha256','WebAppData').update(token).digest();
 raw.set('hash',createHmac('sha256',secret).update('auth_date='+ts+'\nuser='+raw.get('user')).digest('hex'));
 return raw.toString();
}
test('only recent signed Telegram users can sign in',()=>{
 const raw=launch();assert.equal(verifyLaunch(raw,token).id,12);
 for(const bad of [raw+'&user=x',raw.replace('12','13'),launch(1),launch(9999999999),''])assert.equal(verifyLaunch(bad,token),null);
 assert.equal(verifyLaunch(raw,'wrong'),null);
});
test('private bot and Mini App share a user, filter roles and enforce quota and suspension',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name,email,role,created);CREATE TABLE user_admin(user_id,status);CREATE TABLE staff_roles(user_id);CREATE TABLE characters(id,name,owner_id);CREATE TABLE character_admin(character_id,status,rank);CREATE TABLE conversations(id,user_id,character_id);CREATE TABLE messages(id,content,conversation_id,role);INSERT INTO characters VALUES('a','A',NULL),('b','B',NULL),('c','C',NULL);INSERT INTO character_admin VALUES('c','draft',0)");
 const referrals=[];const sent=[],fail=(status)=>{throw Object.assign(Error(),{status})};let quota=true;
 const preferences=[];
 const api=telegram({db,token,recall:{command:(uid,cmd)=>{preferences.push([uid,cmd]);return ["Updated"]}},onReferral:(...args)=>referrals.push(args),origin:'https://example.org',fail,metrics:{touch(){}},community:{mask:m=>m.id==='hidden'?{...m,content:'[hidden]'}:m},create:person=>{db.exec("INSERT INTO users VALUES('u','U','u@example.org','user',0)");db.prepare("INSERT INTO telegram_users(tid,uid) VALUES(?,'u')").run(String(person.id))},visibleCharacter:id=>({id,name:id}),ageAccess:{rating:id=>({rating:id==='b'?'adult':'standard'})},conversation:()=>({id:'conv'}),reply:async(u,c,content,key)=>{assert.equal(key,'telegram-123');if(!quota)fail(402);return {assistantMessage:{content:'reply '+content}}},fetchImpl:async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({ok:true,result:true})}});
 const m={from:{id:12},chat:{id:12,type:'private'},text:'/start p_'+'a'.repeat(32)};
 const click=data=>api.update({callback_query:{id:'1',data,from:m.from,message:m}});
 await api.update({message:{...m,chat:{id:-1,type:'group'}}});assert.equal(sent.length,0);
 await api.update({message:m});assert.deepEqual(referrals,[[12,'p_'+'a'.repeat(32),'telegram']]);assert.match(sent.at(-1).text,/18/);
 await click('adult');assert.deepEqual(sent.at(-1).reply_markup.inline_keyboard.flat().map(x=>x.text),['A','打开 AM08 小程序']);
 assert.equal((await api.login({adult:true,initData:launch()})).id,'u');
 await api.update({message:{...m,text:'/reminders'}});
 await click('remind_on');
 await api.update({message:{...m,text:'/stop'}});
 assert.deepEqual(preferences,[['u','/reminders'],['u','remind_on'],['u','/stop']]);
 await click('pick:b');assert.match(sent.at(-1).text,/不可用/);
 await click('pick:a');await api.update({update_id:123,message:{...m,text:'你好'}});assert.equal(sent.at(-1).text,'reply 你好');
 db.exec("INSERT INTO conversations VALUES('conv','u','a'),('other','someone','a');INSERT INTO messages VALUES('m','来自小程序','conv','user'),('hidden','redacted','conv','assistant'),('another','private','other','user')");
 await api.update({message:{...m,text:'/history'}});assert.match(sent.at(-1).text,/来自小程序/);assert.doesNotMatch(sent.at(-1).text,/private|redacted/);
 quota=false;await api.update({update_id:123,message:{...m,text:'你好'}});assert.match(sent.at(-1).text,/额度/);
 db.exec("INSERT INTO user_admin VALUES('u','suspended')");await assert.rejects(api.login({adult:true,initData:launch()}),e=>e.status===403);
});

test('Telegram sets a valid Mini App menu and continues polling on a rejected locale',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const requests=[],controller=new AbortController();
 const bot=telegram({db,origin:'https://example.test',token,fetchImpl:async(url,opts)=>{
  const method=url.split('/').pop(),payload=JSON.parse(opts.body);
  requests.push({method,payload});
  if(method==='getUpdates')controller.abort();
  return {ok:payload.language_code!=='vi',status:400,json:async()=>({ok:true,result:method==='getUpdates'?[]:{}})};
 }});
 await bot.poll(controller.signal);
 assert.equal(requests.find(r=>r.method==='setChatMenuButton').payload.menu_button.type,'web_app');
 const menus=requests.filter(r=>r.method==='setMyCommands').map(r=>r.payload);
 assert.deepEqual(menus.map(m=>m.language_code),['','en','zh','vi','ja','ko']);
 assert.ok(menus.every(m=>m.commands.length===8 && m.commands.at(-1).command==="stop"));
 assert.equal(requests.at(-1).method,'getUpdates');
});

test('Mini App referral requires the same signed Telegram identity and consumes the button once',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE users(id PRIMARY KEY,name,email,role,created)')
 const messages=[],refs=[]
 const bot=telegram({db,token,origin:'https://example.test',fail:status=>{throw Error(String(status))},onReferral:(...v)=>refs.push(v),fetchImpl:async(_,options)=>{messages.push(JSON.parse(options.body));return Response.json({ok:true,result:true})}})
 const code='b'.repeat(32)
 const message={from:{id:12},chat:{id:12,type:'private'},text:'/start m_'+code}
 await bot.update({message})
 assert.equal(refs.length,0)
 const button=()=>new URL(messages.at(-1).reply_markup.inline_keyboard[0][0].web_app.url).searchParams.get('launch')
 const ticket=button()
 assert.match(ticket,/^[a-f0-9]{48}$/)
 const login=(raw,key=ticket)=>bot.login({initData:raw,launch:key,existingOnly:true})
 await assert.rejects(login('invalid'))
 await login(launch(undefined,13))
 assert.equal(refs.length,0)
 await login(launch());await login(launch())
 assert.deepEqual(refs,[[12,'p_'+code,'mini']])
 await bot.update({message})
 db.exec('UPDATE telegram_partner_launch SET expires=0')
 await login(launch(),button())
 assert.equal(refs.length,1)
})
