// Automatic audio-only conversations; no camera, TRTC SDK or Vidu room.
window.createVoiceCallUI=({api,onTranscript,esc,onError})=>{
 let dialog,call,media,audio,timer,epoch=0,listener,turns,audioContext,muted=false;
 const node=s=>dialog?.querySelector(s),current=t=>t===epoch&&!!dialog?.open;
 const status=text=>{if(node('[data-status]'))node('[data-status]').textContent=text};
 function silence(){try{audio?.stop()}catch{}audio?.disconnect();audio=null;if(node('[data-resume]'))node('[data-resume]').hidden=true}
 async function stop(){++epoch;turns?.close();turns=null;listener?.close();listener=null;clearInterval(timer);media?.getTracks().forEach(t=>t.stop());media=null;silence();audioContext?.close().catch(()=>{});audioContext=null;const old=call;call=null;dialog?.close();dialog?.remove();dialog=null;if(old)try{await api('/api/voice-calls/'+old.id+'/stop',{method:'POST',body:{},keepalive:true})}catch{onError?.('挂断状态暂未确认，语音会话将自动到期；不额外扣积分。')}}
 async function begin(cid){if(!node('[name=consent]').checked){status('请先确认语音处理说明');return}const token=epoch;node('[data-begin]').disabled=true;audioContext=CallAudio.context();audioContext.resume().catch(()=>{});
  try{if(!navigator.mediaDevices?.getUserMedia||!window.CallAudio)throw Error('请使用支持录音的 HTTPS 浏览器');const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});if(!current(token)){stream.getTracks().forEach(t=>t.stop());return}media=stream;stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(current(token))stop()}));
   const result=await api('/api/conversations/'+cid+'/voice-call',{method:'POST',body:{consent:true}});if(!current(token)){await api('/api/voice-calls/'+result.id+'/stop',{method:'POST',body:{}});return}call=result;node('[data-intro]').hidden=true;node('[data-controls]').hidden=false;await listen(token);let polling=false;const deadline=performance.now()+Math.max(0,Date.parse(result.expires)-Date.parse(result.serverTime));
   timer=setInterval(async()=>{if(!current(token))return;const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));node('[data-time]').textContent='剩余 '+remaining+' 秒 · 语音内测不额外扣积分';if(!remaining){await stop();return}if(polling)return;polling=true;try{await api('/api/voice-calls/'+call.id+'/status')}catch{if(current(token)){await stop();onError?.('语音连接已结束')}}finally{polling=false}},5000);
  }catch(e){if(current(token)){await stop();onError?.(e.name==='NotAllowedError'?'未获得麦克风权限':e.message)}}
 }
 async function listen(token){
  turns=CallAudio.turns({interrupt:()=>{silence();status('正在聆听…')},onError:e=>status(e.message),process:async(blob,valid)=>{
   const alive=()=>current(token)&&valid();status('正在识别…');const recording=await CallAudio.base64(blob);if(!alive())return;
   const recognized=await api('/api/voice-calls/'+call.id+'/transcribe',{method:'POST',body:{audio:recording,mime:'audio/wav'}});if(!alive())return;
   if(!recognized.text){status('未听清，继续说话即可。');return}status('你：'+recognized.text);const reply=await onTranscript(recognized.text);if(!alive())return;if(!reply?.id)throw Error('回复未完成，请查看聊天额度或错误提示');
   const speech=await api('/api/voice-calls/'+call.id+'/speak',{method:'POST',body:{messageId:reply.id}});if(!alive())return;
   const bytes=Uint8Array.from(atob(speech.audio),c=>c.charCodeAt(0));const buffer=await audioContext.decodeAudioData(bytes.buffer);if(!alive())return;
   audio=audioContext.createBufferSource();audio.buffer=buffer;audio.connect(audioContext.destination);const source=audio;audio.onended=()=>{if(audio===source){audio=null;if(alive())status('正在聆听，直接说话即可。')}};
   if(audioContext.state!=='running'){node('[data-resume]').hidden=false;status('点击“恢复收听”后继续通话。')}else status('正在回复；直接开口即可打断。');audio.start();
  }});
  listener=await CallAudio.listener({stream:media,context:audioContext,playing:()=>!!audio,onStart:()=>{turns.start();status('正在听你说话，停顿后自动发送…')},onEnd:blob=>turns.submit(blob),onError:e=>{status(e.message);node('[data-resume]').hidden=false}});
  if(!current(token)){listener.close();return}status('自动聆听已开启，直接说话即可。');
 }
 async function open(cid,name,image){await stop();const token=epoch,cap=await api('/api/voice-calls/capabilities');if(token!==epoch)return;if(!cap.available)throw Error('语音服务暂未开启');dialog=document.createElement('dialog');dialog.className='digital-call voice-call';dialog.innerHTML=`<div class="call-heading"><strong><span translate="no">${esc(name)}</span> · <span>语音通话</span></strong><button class="btn secondary" data-end>挂断</button></div><img class="voice-portrait" src="${esc(image)}" alt="角色头像"><p data-time>最多 120 秒 · 语音内测不额外扣积分</p><p data-status role="status">通话中自动检测说话，停顿后发送；开口即可打断回复。切到后台会自动挂断。</p><section data-intro><label><input type="checkbox" name="consent">同意在通话期间自动收音，将检测到的语音片段用于识别，并合成已审核的聊天回复。文字聊天额度仍适用。</label><button class="btn" data-begin>开始语音通话</button></section><div data-controls hidden><button class="btn" data-mute aria-pressed="false">静音麦克风</button><button class="btn secondary" data-interrupt>打断回复</button><button class="btn secondary" data-resume hidden>恢复收听</button></div>`;document.body.append(dialog);dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();stop()});node('[data-end]').onclick=stop;node('[data-begin]').onclick=()=>begin(cid);muted=false;node('[data-mute]').onclick=()=>{muted=!muted;listener?.mute(muted);if(muted)turns?.cancel();node('[data-mute]').textContent=muted?'取消静音':'静音麦克风';node('[data-mute]').setAttribute('aria-pressed',String(muted));status(muted?'麦克风已静音':'自动聆听已开启')};node('[data-interrupt]').onclick=()=>{turns?.cancel();status('已打断回复，继续说话即可。')};node('[data-resume]').onclick=()=>audioContext?.resume().then(()=>{node('[data-resume]').hidden=true;status('自动聆听已恢复')}).catch(()=>status('声音无法播放，请重试'));
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog?.open)stop()});window.addEventListener('pagehide',stop);window.addEventListener('hashchange',stop);return {open,stop};
};
