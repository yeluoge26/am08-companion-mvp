// Anchor countdowns to server time and a monotonic clock, not the device wall clock.
window.createCallClock=()=>{
 let serverMs=null,receivedAt=0;
 return {sync(snapshot){const stamp=Date.parse(snapshot.serverTime);if(Number.isFinite(stamp)){serverMs=stamp;receivedAt=performance.now()}},now(){return serverMs===null?Date.now():serverMs+Math.max(0,performance.now()-receivedAt)}};
};
// AM08 call UI. Camera frames stay local; only microphone recordings are
// transcribed. Character dialogue is generated and reviewed by the existing chat.
window.createDigitalHumanUI=({api,onTranscript,esc,onError})=>{
 let dialog,call,media,rtc,recorder,timer,poll,recordTimer,epoch=0,processing=false,polling=false;
 let resumeAudio=[];const clock=window.createCallClock();
 const node=s=>dialog?.querySelector(s);
 const status=text=>{if(node('[data-call-status]'))node('[data-call-status]').textContent=text};
 const current=token=>token===epoch&&!!dialog?.open;
 async function stop(){
  ++epoch;clearInterval(timer);clearInterval(poll);clearTimeout(recordTimer);
  if(recorder?.state==='recording'){recorder.onstop=null;recorder.stop()}recorder=null;
  media?.getTracks().forEach(t=>t.stop());media=null;processing=false;
  const oldRTC=rtc;rtc=null;const old=call;call=null;dialog?.close();dialog?.remove();dialog=null;
  const ending=old?(async()=>{try{let result=await api('/api/calls/'+old.id+'/stop',{method:'POST',body:{},keepalive:true});for(let n=0;result.status==='ending'&&n<10;n++){await new Promise(r=>setTimeout(r,1000));result=await api('/api/calls/'+old.id+'/status')}if(typeof result.charged==='number'&&['ended','failed','cancelled'].includes(result.status))onError?.('通话已结束，本次扣除 '+result.charged+' 积分；未使用的冻结积分已释放');else onError?.('通话已挂断，结算处理中，请到积分账本查看结果')}catch{onError?.('结束请求暂未确认，请到积分账本查看结算')}})():Promise.resolve();
  if(oldRTC){try{await oldRTC.exitRoom()}catch{}try{oldRTC.destroy()}catch{}}await ending;
 }
 function loadSDK(){if(window.TRTC)return Promise.resolve();return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://web.sdk.qcloud.com/trtc/webrtc/v5/dist/trtc.js';script.onload=()=>window.TRTC?resolve():reject(Error('视频组件加载失败'));script.onerror=()=>reject(Error('视频组件加载失败，请检查网络'));document.head.append(script)})}
 async function waitForFrames(token){
  const deadline=performance.now()+8000;let previous=-1;
  while(current(token)&&performance.now()<deadline){
   const video=node('[data-call-remote] video');
   if(video&&video.videoWidth>0&&video.readyState>=2&&!video.paused){const frames=video.getVideoPlaybackQuality?.().totalVideoFrames??video.currentTime;if(previous>=0&&frames>previous)return;previous=frames}
   await new Promise(resolve=>setTimeout(resolve,150));
  }
  throw Error('未收到可播放的数字人画面，通话已取消');
 }
 async function join(room,token){
  await loadSDK();if(!current(token))return;
  rtc=TRTC.create();resumeAudio=[];
  rtc.on(TRTC.EVENT.AUTOPLAY_FAILED,e=>{if(typeof e.resume==='function')resumeAudio.push(e.resume);if(node('[data-call-audio]'))node('[data-call-audio]').hidden=false});
  rtc.on(TRTC.EVENT.REMOTE_VIDEO_AVAILABLE,async e=>{try{if(!current(token))return;await rtc.startRemoteVideo({userId:e.userId,streamType:e.streamType,view:node('[data-call-remote]'),option:{fillMode:'contain'}});await waitForFrames(token);if(!current(token))return;if(node('[data-call-still]'))node('[data-call-still]').hidden=true;const ready=await api('/api/calls/'+call.id+'/ready',{method:'POST',body:{}});if(!current(token))return;call={...call,...ready};clock.sync(ready);node('[data-call-record]').disabled=false;status('已连接数字人。点击“开始说话”录音。')}catch(e){if(current(token)){await stop();onError?.(e.message||'视频暂时无法播放')}}});
  rtc.on(TRTC.EVENT.ERROR,()=>status('音视频连接异常，请结束后重试'));
  await rtc.enterRoom({sdkAppId:Number(room.app_id),userId:room.user_id,userSig:room.token,strRoomId:String(room.channel_id),scene:'rtc',enableAutoPlayDialog:false});
 }
 async function begin(cid,video,capabilities){
  if(!node('[name=consent]').checked){status('请先确认语音处理说明');return}
  const token=epoch;node('[data-call-begin]').disabled=true;status('请允许使用麦克风'+(video?'和摄像头':'')+'…');
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('请使用支持录音的 HTTPS 浏览器');
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:video?{width:640,height:480,facingMode:'user'}:false});
   if(!current(token)){stream.getTracks().forEach(t=>t.stop());return}media=stream;
   media.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(current(token))stop()}));
   if(video){const local=node('[data-call-local]');local.srcObject=media;local.hidden=false;await local.play()}
   const created=await api('/api/conversations/'+cid+'/call',{method:'POST',body:{consent:true,acceptPrice:capabilities.pricePerSecond,maxSeconds:Number(node('[name=maxSeconds]').value),requestKey:crypto.randomUUID()}});
   if(!current(token)){await api('/api/calls/'+created.id+'/stop',{method:'POST',body:{}});return}call=created;clock.sync(created);
   while(['queued','starting'].includes(call.status)){status(call.status==='queued'?'排队中，第 '+call.queuePosition+' 位；不扣积分，可随时取消。':'正在准备独立房间，不扣积分…');await new Promise(r=>setTimeout(r,2000));if(!current(token))return;const queued=await api('/api/calls/'+call.id+'/status');if(!current(token))return;call={...call,...queued};clock.sync(queued)}
   if(call.status!=='active')throw Error('通话未接通，冻结积分已释放');
   node('[data-call-intro]').hidden=true;node('[data-call-controls]').hidden=false;status('正在连接数字人画面…');
   await join(call.rtc,token);if(!current(token))return;
   timer=setInterval(()=>{if(!call)return;const seconds=Math.max(0,Math.ceil((Date.parse(call.expires)-clock.now())/1000));const elapsed=call.readyAt?Math.min(call.maxSeconds,Math.max(0,Math.floor((clock.now()-Date.parse(call.readyAt))/1000))):0;node('[data-call-time]').textContent=call.readyAt?'已接通 '+elapsed+' 秒 · 预计 '+elapsed*call.pricePerSecond+' 积分 · 剩余 '+seconds+' 秒':'连接中 · 不扣积分';if(!seconds)stop()},1000);
   poll=setInterval(async()=>{if(polling||!call)return;polling=true;try{const s=await api('/api/calls/'+call.id+'/status');if(current(token)&&['ended','failed','cancelled'].includes(s.status))await stop();else if(current(token)&&s.speechFailed)status('语音播报失败，文字回复已保存。请稍后重试。')}catch{if(current(token))status('连接状态检查失败；通话将在限时后自动结束')}finally{polling=false}},4000);
  }catch(e){if(current(token)){const message=e.name==='NotAllowedError'?'未获得麦克风或摄像头权限':e.message;await stop();onError?.(message)}}
 }
 async function record(){
  if(!call||processing)return;
  if(recorder?.state==='recording'){clearTimeout(recordTimer);recorder.stop();return}
  processing=true;node('[data-call-record]').disabled=true;
  const token=epoch,chunks=[];const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t));
  try{
   recorder=new MediaRecorder(new MediaStream(media.getAudioTracks()),mime?{mimeType:mime}:undefined);const rec=recorder;
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onstop=async()=>{
    recorder=null;if(!current(token)||!call)return;processing=true;node('[data-call-record]').disabled=true;status('正在识别并生成回复…');
    try{
     const blob=new Blob(chunks,{type:rec.mimeType});if(blob.size>2097152)throw Error('录音超过 2MB，请缩短后重试');
     const audio=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)});
     const text=await api('/api/calls/'+call.id+'/transcribe',{method:'POST',body:{audio,mime:rec.mimeType.split(';')[0]}});if(!current(token))return;
     if(text.text){status('你：'+text.text);const reply=await onTranscript(text.text);if(!current(token))return;if(reply?.id){await api('/api/calls/'+call.id+'/speak',{method:'POST',body:{messageId:reply.id}});if(current(token))status('回复已提交播报；你可以打断或继续说话。')}else {await stop();onError?.('回复未完成，已结束通话，请查看聊天额度或错误提示。')}}
     else status('未听清，请再试一次。');
    }catch(e){if(current(token))status(e.message)}finally{if(current(token)){processing=false;node('[data-call-record]').disabled=false;node('[data-call-record]').textContent='开始说话'}}
   };
   await api('/api/calls/'+call.id+'/interrupt',{method:'POST',body:{}});if(!current(token))return;
   rec.start();processing=false;node('[data-call-record]').disabled=false;node('[data-call-record]').textContent='结束录音并发送';status('正在录音，点击结束发送（最多 20 秒）。');recordTimer=setTimeout(()=>{if(rec.state==='recording')rec.stop()},20000);
  }catch(e){if(current(token)){processing=false;recorder=null;node('[data-call-record]').disabled=false;status(e.message)}}
 }
 async function open(conversationId,name,image){
  await stop();const token=epoch,capabilities=await api('/api/calls/capabilities');if(token!==epoch)return;if(!capabilities.available)throw Error('数字人服务暂未开启');
  dialog=document.createElement('dialog');dialog.className='digital-call';dialog.innerHTML=`<div class="call-heading"><strong>${esc(name)} · AI 数字人</strong><span data-call-time>最多 ${Math.min(30,capabilities.maxSeconds)} 秒</span><button class="btn secondary small" data-call-end>挂断</button></div><div class="call-stage"><img data-call-still src="${esc(image)}" alt="角色形象"><div data-call-remote></div><video data-call-local muted playsinline hidden></video></div><p data-call-status role="status">麦克风录音用于语音识别；摄像头仅本机预览，不上传。不进行视频内容理解。</p><section data-call-intro><label><input type="checkbox" name="camera">开启本机摄像头预览</label><label><input type="checkbox" name="consent">同意将录音用于语音识别，并由数字人服务播报 AI 回复；${capabilities.pricePerSecond} 积分/秒（每分钟 ${capabilities.pricePerSecond*60} 积分）；排队和未接通不扣费。按接通后的完整秒数结算，不满一秒不计。文字聊天访问规则仍适用。</label><label>最长通话秒数<input name="maxSeconds" type="number" min="10" max="${capabilities.maxSeconds}" value="${Math.min(30,capabilities.maxSeconds)}" step="1"></label><p>开始时冻结“最长秒数 × ${capabilities.pricePerSecond}”积分，结束后释放未使用部分。连接期间的说话、思考和正常回复等待均计时。</p><button class="btn" data-call-begin>确认价格并开始通话</button></section><div data-call-controls hidden><button class="btn" data-call-record disabled>开始说话</button><button class="btn secondary" data-call-interrupt>打断回复</button><button class="btn secondary" data-call-audio hidden>点击开启声音</button></div>`;
  document.body.append(dialog);dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();stop()});node('[data-call-end]').onclick=stop;
  node('[name=maxSeconds]').oninput=()=>{node('[data-call-time]').textContent='最多 '+node('[name=maxSeconds]').value+' 秒'};
  node('[data-call-begin]').onclick=()=>begin(conversationId,node('[name=camera]').checked,capabilities);node('[data-call-record]').onclick=record;
  node('[data-call-interrupt]').onclick=async()=>{if(call){try{await api('/api/calls/'+call.id+'/interrupt',{method:'POST',body:{}});status('已打断数字人播报')}catch(e){status(e.message)}}};
  node('[data-call-audio]').onclick=()=>{for(const resume of resumeAudio)Promise.resolve(resume()).catch(()=>{});resumeAudio=[];node('[data-call-audio]').hidden=true};
 }
 window.addEventListener('pagehide',stop);window.addEventListener('hashchange',stop);
 return {open,stop};
};
