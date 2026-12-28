import { displayName, withLocale, choose } from './locale.mjs';
import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';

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

export function telegram({recall,db,token,origin,onReferral,create,fail,visibleCharacter,ageAccess,operations,conversation,reply,metrics,community,fetchImpl=fetch}){
 const one=(q,...a)=>db.prepare(q).get(...a),run=(q,...a)=>db.prepare(q).run(...a);
 db.exec('CREATE TABLE IF NOT EXISTS telegram_users(tid TEXT PRIMARY KEY,uid TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,selected TEXT);CREATE TABLE IF NOT EXISTS telegram_cursor(bot TEXT PRIMARY KEY,offset INTEGER)');
 // A menu Web App does not receive a signed start_param. Exchange a short-lived
 // button ticket only after Telegram has authenticated the same private user.
 db.exec(`CREATE TABLE IF NOT EXISTS telegram_partner_launch(
    ticket TEXT PRIMARY KEY, owner TEXT NOT NULL, referral TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS tg_launch_expiry ON telegram_partner_launch(expires);`);
 const launchOwner=tid=>createHmac('sha256',token).update('partner-launch:'+tid).digest('hex');
 function miniButton(tid,code){
   const ticket=randomBytes(24).toString('hex');
   run('DELETE FROM telegram_partner_launch WHERE expires<=?',Date.now());
   run('INSERT INTO telegram_partner_launch VALUES(?,?,?,?)',ticket,launchOwner(tid),'p_'+code,Date.now()+1800000);
   const button=app();
   button.web_app.url+='&launch='+ticket;
   return button;
 }
 const lookup=tid=>one('SELECT u.id,u.name,u.email,u.role,u.created,t.selected FROM telegram_users t JOIN users u ON u.id=t.uid WHERE t.tid=?',String(tid));
 async function account(person,allow){
  let u=lookup(person.id);
  if(!u&&allow){await create(person);u=lookup(person.id)}
  if(u&&(u.role!=='user'||one("SELECT 1 FROM user_admin WHERE user_id=? AND status='suspended'",u.id)||one('SELECT 1 FROM staff_roles WHERE user_id=?',u.id)))fail(403,'Account unavailable');
  return u;
 }
 async function login(body){
  if(!token)fail(503,choose('Telegram 机器人尚未配置','Chưa cấu hình bot Telegram','Telegramボット未設定','텔레그램 봇이 설정되지 않았습니다','Telegram bot is not configured'));
  const person=verifyLaunch(body.initData,token);
  if(!person)fail(401,choose('Telegram 登录已过期，请重新打开小程序','Phiên đã hết hạn. Hãy mở lại ứng dụng.','ログイン期限が切れました。ミニアプリを開き直してください。','로그인이 만료되었습니다. 미니 앱을 다시 여세요.','Telegram login expired. Reopen the Mini App.'));
  let start=new URLSearchParams(body.initData).get('start_param');
  if (/^p_[a-f0-9]{32}$/.test(start)) console.info("Telegram Mini App: signed referral received");
  if(!start&&typeof body.launch==='string'&&/^[a-f0-9]{48}$/.test(body.launch)){
    start=one('DELETE FROM telegram_partner_launch WHERE ticket=? AND owner=? AND expires>? RETURNING referral',body.launch,launchOwner(person.id),Date.now())?.referral;
  }
  if(start)onReferral?.(person.id,start,'mini');
  if(body.existingOnly===true)return account(person,false);
  if(body.adult!==true)fail(400,choose('请先确认年龄','Hãy xác nhận tuổi trước.','先に年齢をご確認ください。','먼저 나이를 확인하세요.','Confirm your age first.'));
  return account(person,true);
 }
 const app=()=>({text:choose('打开 AM08 小程序','Mở AM08','AM08を開く','AM08 열기','Open AM08'),web_app:{url:origin+'/telegram?v=consent2'}});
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
  const send=(text,rows=[])=>api('sendMessage',{chat_id:target,text,reply_markup:{inline_keyboard:[...rows,[app()]]}});
  try{
   if(!cb&&typeof m.text==='string'){
    const launch=m.text.trim().match(/^\/start(?:@\w+)?\s+m_([a-f0-9]{32})$/);
    if(launch&&token){
      return api('sendMessage',{chat_id:target,text:choose('点击下方按钮打开 AM08 小程序。','Mở AM08 bằng nút bên dưới.','下のボタンで AM08 を開いてください。','아래 버튼으로 AM08을 열어 주세요.','Open AM08 using the button below.'),
        reply_markup:{inline_keyboard:[[miniButton(target,launch[1])]]}});
    }
    const referral=m.text.trim().match(/^\/start(?:@\w+)?\s+(p_[a-f0-9]{32})$/)
    if(referral)onReferral?.(p.id,referral[1],'telegram')
   }
   const u=await account(p,cb?.data==='adult');
   if(!u)return send(choose('欢迎来到 AM08。仅限年满 18 岁的用户。确认后将创建 Telegram 专属账号，私聊文字会保存到 AM08 并交由 AI 处理。请勿发送敏感信息。','Chào mừng đến AM08. Chỉ dành cho người từ đủ 18 tuổi. Sau khi xác nhận, tài khoản Telegram riêng sẽ được tạo. Tin nhắn riêng được lưu tại AM08 và xử lý bởi AI. Đừng gửi thông tin nhạy cảm.','AM08へようこそ。18歳以上限定です。確認後にTelegram専用アカウントを作成します。個別の会話はAM08に保存されAIが処理します。機密情報を送信しないでください。','AM08에 오신 것을 환영합니다. 만 18세 이상만 이용할 수 있습니다. 확인하면 텔레그램 전용 계정이 생성되고 개인 대화는 AM08에 저장되어 AI가 처리합니다. 민감한 정보는 보내지 마세요.','Welcome to AM08. You must be at least 18. Confirming creates a Telegram-linked account. AM08 stores your private chat messages and sends them to AI for processing. Do not send sensitive information.'),[[button(choose('我已满 18 岁，同意进入','Tôi đủ 18 tuổi và đồng ý','18歳以上です。同意します','만 18세 이상이며 동의합니다','I am 18 or older and agree'),'adult')]]);
   metrics.touch(u.id);
   const text=m.text?.trim()||'',cmd=cb?cb.data:text.split(/\s/)[0].split('@')[0];
   if(recall && (["/reminders","/stop"].includes(cmd) || (cb && ["remind_on","remind_off"].includes(cmd))))
     return send(...recall.command(u.id,cmd,p.language_code));
   const standard=cid=>{const c=visibleCharacter(cid,u);if(c.owner_id||ageAccess.rating(cid).rating!=='standard')fail(404,'Unavailable');return c};
   if(cmd==='/history'){
    if(!u.selected)return send(choose('请先用 /roles 选择角色。','Dùng /roles để chọn nhân vật.','/roles でキャラクターを選んでください。','/roles 명령으로 캐릭터를 선택하세요.','Choose a character with /roles first.'));
    const c=standard(u.selected);
    const conv=one('SELECT id FROM conversations WHERE user_id=? AND character_id=?',u.id,c.id);
    if(!conv)return send(choose('暂无记录，请先选择角色开始聊天。','Chưa có hội thoại. Hãy chọn nhân vật.','履歴がありません。キャラクターを選んでください。','대화 기록이 없습니다. 캐릭터를 선택하세요.','No history yet. Choose a character to start chatting.'));
    const rows=db.prepare("SELECT * FROM messages WHERE conversation_id=? AND role IN ('user','assistant') ORDER BY rowid DESC LIMIT 8").all(conv.id).reverse().map(community.mask);
    const lines=rows.map(row=>(row.role==='user'?choose('你','Bạn','あなた','나','You'):displayName(c.id,c.name).slice(0,40))+'：'+row.content.slice(0,350)+(row.content.length>350?'…':''));
    return send(displayName(c.id,c.name).slice(0,60)+choose(' · 最近对话\n',' · Gần đây\n',' · 最近の会話\n',' · 최근 대화\n',' · Recent chat\n')+(lines.join('\n\n')||choose('暂无消息','Chưa có tin nhắn','メッセージなし','메시지 없음','No messages yet')));
   }
   if(cmd==='/me'){
    const a=operations.access(u.id);
    return send((a.subscribed?choose('会员','Thành viên','会員','회원','Member'):choose('普通用户','Người dùng thường','一般ユーザー','일반 사용자','Standard user'))+' · '+(a.unlimited?choose('不限免费条数','Không giới hạn','無制限','무제한','Unlimited replies'):choose('剩余免费消息 ','Lượt miễn phí còn lại ','残り無料回数 ','남은 무료 횟수 ','Free replies left ')+a.remaining)+choose('\n可在小程序查看对话与积分。','\nXem hội thoại và điểm trong ứng dụng.','\nミニアプリで会話とポイントを確認できます。','\n미니 앱에서 대화와 포인트를 확인하세요.',' \nSee conversations and credits in the Mini App.'));
   }
   if(cb&&typeof cmd==='string'&&cmd.startsWith('pick:')){
    const c=standard(cmd.slice(5));const conv=conversation(u,c);
    run('UPDATE telegram_users SET selected=? WHERE uid=?',c.id,u.id);
    const greeting=one("SELECT id,content FROM messages WHERE conversation_id=? AND role='assistant' ORDER BY rowid LIMIT 1",conv.id);
    return send(choose('已选择 ','Đã chọn ','選択済み ','선택 완료 ','Selected ')+displayName(c.id,c.name)+choose('。直接发送文字开始聊天。','. Gửi tin nhắn để bắt đầu.','。メッセージを送って会話を始めましょう。','. 메시지를 보내 대화를 시작하세요.','. Send a message to start chatting.')+(greeting&&!community.blocked("message",greeting.id)&&!one('SELECT 1 FROM messages WHERE conversation_id=? AND role=?',conv.id,'user')?'\n\n'+greeting.content.slice(0,1800):''),[[button(choose('更换角色','Đổi nhân vật','キャラクター変更','캐릭터 변경','Switch character'),'page:0')]]);
   }
   if(cb||['/start','/help','/roles','/search'].includes(cmd)||!u.selected){
    const query=cmd==='/search'?text.split(/\s+/).slice(1).join(' ').toLowerCase():'';
    const page=cb&&/^page:\d+$/.test(cmd)?Number(cmd.slice(5)):0;
    const roles=[];
    for(const c of db.prepare("SELECT c.id,c.name FROM characters c LEFT JOIN character_admin a ON a.character_id=c.id WHERE c.owner_id IS NULL AND COALESCE(a.status,'published')='published' ORDER BY COALESCE(a.rank,0) DESC,c.id").iterate()){
     if(!(c.name+' '+displayName(c.id,c.name)).toLowerCase().includes(query)||Buffer.byteLength(c.id)>59)continue;
     try{standard(c.id)}catch{continue}
     roles.push(c);if(roles.length>page*6+6)break;
    }
    const rows=roles.slice(page*6,page*6+6).map(c=>[button(displayName(c.id,c.name).slice(0,45),'pick:'+c.id)]);
    const nav=[];if(page)nav.push(button(choose('上一页','Trước','前へ','이전','Previous'),'page:'+(page-1)));if(!query&&roles.length>page*6+6)nav.push(button(choose('下一页','Tiếp','次へ','다음','Next'),'page:'+(page+1)));if(nav.length)rows.push(nav);
    return send((rows.length?choose('选择角色后直接发消息。','Chọn nhân vật rồi gửi tin nhắn.','キャラクターを選びメッセージを送ってください。','캐릭터를 선택하고 메시지를 보내세요.','Choose a character and send a message.'):choose('未找到角色，请换个关键词。','Không tìm thấy. Thử từ khác.','見つかりません。別の語で検索してください。','검색 결과가 없습니다. 다른 단어로 검색하세요.','No matches. Try another keyword.'))+choose('\n/search 名称  搜索角色\n/roles  更换角色\n/history  最近对话\n/me  查看额度\n机器人只展示普通角色。','\n/search tên  Tìm nhân vật\n/roles  Đổi nhân vật\n/history  Gần đây\n/me  Hạn mức\nBot chỉ hiển thị nhân vật thông thường.','\n/search 名前  検索\n/roles  切替\n/history  最近の会話\n/me  残り回数\n一般向けキャラクターのみ表示します。','\n/search 이름  검색\n/roles  캐릭터 변경\n/history  최근 대화\n/me  남은 횟수\n일반 캐릭터만 표시됩니다.','\n/search name  Find characters\n/roles  Switch character\n/history  Recent chat\n/me  Check quota\nOnly standard characters are available in the bot.'),rows);
   }
   if(!text||text.startsWith('/'))return send(choose('请发送文字，或用 /roles 选择角色。','Gửi tin nhắn hoặc chọn nhân vật bằng /roles.','文字を送るか /roles で選択してください。','텍스트를 보내거나 /roles 로 선택하세요.','Send text or choose a character with /roles.'));
   const c=standard(u.selected),conv=conversation(u,c);
   await api('sendChatAction',{chat_id:target,action:'typing'}).catch(()=>{});
   const result=await reply(u,conv,text,'telegram-'+event.update_id);
   standard(c.id);if(!await account(p,false))return;
   const output=result.assistantMessage?.content;
   if(!output)return send(result.replyError?.includes('AI key')?choose('AI 服务授权失效，消息已保存，未扣免费额度。服务恢复后可在小程序重试。','Lỗi xác thực AI. Tin nhắn đã lưu, không trừ lượt. Thử lại trong ứng dụng sau khi khôi phục.','AI認証エラー。送信内容は保存され無料回数は減りません。復旧後ミニアプリで再試行してください。','AI 인증 오류입니다. 메시지를 저장했고 무료 횟수는 차감하지 않았습니다. 복구 후 미니 앱에서 다시 시도하세요.','AI authorization failed. Your message was saved and no free reply was used. Retry in the Mini App once service resumes.'):choose('暂时无法生成回复，消息已保存，未扣免费额度。','Chưa thể trả lời. Đã lưu tin nhắn, không trừ lượt.','返信できません。保存済みで無料回数は減りません。','지금 답할 수 없습니다. 메시지는 저장했고 무료 횟수는 차감하지 않았습니다.','No reply available right now. Your message was saved and no free reply was used.'));
   const chars=Array.from(output);for(let i=0;i<chars.length;i+=2000)await send(chars.slice(i,i+2000).join(''));
  }catch(e){
   if(!e.status)throw e;
   return send(({402:choose('免费额度已用完，请在小程序查看会员和邀请码。','Đã hết lượt. Xem gói thành viên và mã mời trong ứng dụng.','無料回数を使い切りました。ミニアプリで会員情報と招待コードを確認してください。','무료 횟수를 모두 사용했습니다. 미니 앱에서 멤버십 및 초대 코드를 확인하세요.','Free replies used up. See membership and invitations in the Mini App.'),403:choose('账号或内容暂不可用。','Tài khoản hoặc nội dung không khả dụng.','アカウントまたはコンテンツは利用できません。','계정 또는 콘텐츠를 사용할 수 없습니다.','Account or content unavailable.'),404:choose('该角色已不可用，请用 /roles 重新选择。','Nhân vật không khả dụng. Chọn lại bằng /roles.','このキャラクターは利用できません。/roles で再選択してください。','이 캐릭터는 이용할 수 없습니다. /roles 로 다시 선택하세요.','This character is unavailable. Choose another with /roles.'),429:choose('发送过快，请稍后再试。','Gửi quá nhanh. Thử lại sau.','送信が速すぎます。しばらくお待ちください。','너무 빠릅니다. 잠시 후 다시 시도하세요.','Too many messages. Try again shortly.')})[e.status]||choose('本次消息未能处理，请检查内容或稍后重试。','Không thể xử lý. Kiểm tra hoặc thử lại sau.','処理できません。内容を確認するか後で再試行してください。','처리할 수 없습니다. 내용을 확인하거나 나중에 다시 시도하세요.','Message could not be processed. Check the content or try again later.'));
  }
 }
 async function poll(signal){
  if(!token)return;
  const bot=token.split(':')[0];let configured=false;
  while(!signal?.aborted)try{
   if(!configured){
    const info=await api('getWebhookInfo',{});if(info.url){console.error('Telegram webhook already in use; polling disabled');return}
    const setup=async(method,body)=>{try{await api(method,body)}catch{console.error('Telegram menu setup failed',method,body.language_code||'default')}};
    await setup('setChatMenuButton',{menu_button:{type:'web_app',...app(),text:'AM08'}});
    const commands=['start','roles','search','history','me','help','reminders','stop'];
    const descriptions={
     en:['Get started','Characters','Search by name','Recent chat','My quota','Help'],
     zh:['开始使用','角色广场','按名称搜索角色','当前角色的最近对话','我的额度','帮助'],
     vi:['Bắt đầu','Nhân vật','Tìm theo tên','Trò chuyện gần đây','Hạn mức của tôi','Trợ giúp'],
     ja:['はじめる','キャラクター一覧','名前で検索','最近の会話','利用残量','ヘルプ'],
     ko:['시작하기','캐릭터 목록','이름으로 검색','최근 대화','내 이용 한도','도움말']
    };
    for(const [k,labels] of Object.entries(descriptions))
      labels.push(...({zh:['优惠提醒设置','停止优惠提醒'],en:['Offer reminders','Stop reminders'],vi:['Nhắc ưu đãi','Dừng nhắc'],ja:['特典のお知らせ','配信停止'],ko:['혜택 알림','알림 중지']})[k]);
    for(const [language_code,labels] of Object.entries({'':descriptions.en,...descriptions})){
     await setup('setMyCommands',{language_code,commands:commands.map((command,i)=>({command,description:labels[i]}))});
    }
    configured=true;
   }
   const offset=one('SELECT offset FROM telegram_cursor WHERE bot=?',bot)?.offset||0;
   const events=await api('getUpdates',{offset,timeout:25,limit:10,allowed_updates:['message','callback_query']});
   for(const e of events){
    if(e.update_id<offset)continue;
    try{await withLocale((e.callback_query?.from||e.message?.from)?.language_code,()=>update(e))}catch(err){if(!['Telegram API 403','Telegram API 400'].includes(err.message))throw err}
    run('INSERT OR REPLACE INTO telegram_cursor VALUES(?,?)',bot,e.update_id+1);
   }
  }catch{console.error('Telegram connection failed; retrying');await new Promise(r=>setTimeout(r,10000))}
 }
 return {login,update,poll,notify:payload=>api("sendMessage",payload)};
}
