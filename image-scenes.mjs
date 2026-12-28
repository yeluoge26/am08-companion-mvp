import { roleTranslation } from './locale.mjs';
export function createImageScenes({db,fail,visibleCharacter,mask,personaPrompt,generate,config,safety,limit}){
 async function compose({uid,guestId,characterId,conversationId}){
  if(typeof characterId!=='string'||!characterId||characterId.length>100||conversationId!==undefined&&typeof conversationId!=='string')fail(400,'Invalid scene context');
  const character=visibleCharacter(characterId,uid?{id:uid}:null);
  let rows=[],cid=conversationId;
  if(guestId){
   if(conversationId)fail(400,'Guest scenes cannot use member conversations');
   rows=db.prepare("SELECT id,role,content FROM (SELECT rowid,id,role,content FROM guest_messages WHERE guest_id=? AND character_id=? ORDER BY rowid DESC LIMIT 12) ORDER BY rowid").all(guestId,characterId);
  }else{
   if(!uid)fail(401,'Please sign in');
   const conv=cid?db.prepare('SELECT * FROM conversations WHERE id=? AND user_id=? AND character_id=?').get(cid,uid,characterId):db.prepare('SELECT * FROM conversations WHERE user_id=? AND character_id=? ORDER BY updated DESC LIMIT 1').get(uid,characterId);
   if(cid&&!conv)fail(404,'Conversation not found');
   cid=conv?.id;if(cid)rows=db.prepare("SELECT id,role,content FROM (SELECT rowid,id,role,content FROM messages WHERE conversation_id=? AND role IN ('user','assistant') ORDER BY rowid DESC LIMIT 12) ORDER BY rowid").all(cid);
  }
  const actor={id:uid||'guest:'+guestId,email:''};limit('image-scene:'+actor.id,12,3600000);
  rows=rows.map(mask).filter(m=>m.content&&!m.moderated).map(m=>({role:m.role,content:m.content.slice(0,1600)}));
  const context={character:{name:character.name,description:(character.owner_id?character.description:roleTranslation(character.id,'description',character.description)).slice(0,7000),persona:personaPrompt(character).slice(0,5000)},recentDialogue:rows};
  if(safety.evaluate(actor,JSON.stringify(context),'input').rules.length)fail(422,'当前对话含待核验内容，暂不能构思场景。');
  const scene=await generate(context,{config:config(),budgetUser:actor.id});
  visibleCharacter(characterId,uid?{id:uid}:null);
  if(safety.evaluate(actor,scene.title+'\n'+scene.prompt,'output').rules.length)fail(422,'场景描述未通过内容检查，请重新构思。');
  return {...scene,characterId,conversationId:cid||null,contextMessages:rows.length,source:rows.length?'conversation':'character',providerAvailable:false,charged:0};
 }
 return {compose};
}
