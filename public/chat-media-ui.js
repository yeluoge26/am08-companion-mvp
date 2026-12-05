window.ChatMediaUI=(()=>{
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function panel(c,{guest=false,conversationId='',capabilities={available:false}}={}){
 const profile='#profile/'+encodeURIComponent(c.id);
 return `<section class="chat-media" aria-label="角色形象与互动"><a class="chat-portrait" href="${profile}/images" aria-label="查看角色图集"><img src="${esc(c.image)}" alt="${esc(c.name)}"></a><div class="chat-media-content"><strong translate="no">${esc(c.name)}</strong><p class="muted">与你一起，续写故事</p><nav class="chat-media-actions" aria-label="聊天互动"><a class="chip" href="${profile}/images">角色图集</a><a class="chip" href="#generate/${encodeURIComponent(c.id)}">生成图片</a><button class="chip" data-action="${guest?'guest-call':'digital-call'}" data-id="${esc(conversationId)}" data-name="${esc(c.name)}" data-image="${esc(c.image)}">视频通话</button></nav><p class="chat-media-status">生图暂未开放 · 可保存草稿，不扣积分</p><p class="chat-media-status">${guest?'视频通话需登录，按账户积分结算':capabilities.available?`视频通话 ${esc(capabilities.pricePerSecond)} 积分/秒 · 接通后计费`:'数字人服务暂未开启 · 不会扣费'}</p></div></section>`;
 }
 return {panel};
})();
