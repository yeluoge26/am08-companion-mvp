// Local energy VAD with pre-roll. PCM is uploaded only after a speech segment.
(function(root){
 function segmenter({rate,onStart,onEnd,playing=()=>false}){
  let pre=[],frames=[],speech=false,high=0,quiet=0,total=0,noise=.002;
  const reset=()=>{pre=[];frames=[];speech=false;high=0;quiet=0;total=0};
  return {reset,push(samples){
   const ms=samples.length/rate*1000;let sum=0;for(const v of samples)sum+=v*v;const rms=Math.sqrt(sum/samples.length);
   const threshold=Math.max(playing()?.025:.012,noise*(playing()?4:3));
   const loud=rms>threshold;
   if(!speech){
    pre.push(samples);while(pre.reduce((n,a)=>n+a.length,0)>rate*.35)pre.shift();
    if(!loud){high=0;if(rms<.015)noise=noise*.98+rms*.02;return}
    high+=ms;if(high<(playing()?220:140))return;
    speech=true;frames=pre;pre=[];total=frames.reduce((n,a)=>n+a.length,0)/rate*1000;quiet=0;onStart();return;
   }
   frames.push(samples);total+=ms;quiet=loud?0:quiet+ms;
   if(quiet>=850||total>=19000){const result=frames;reset();onEnd(result,rate)}
  }};
 }
 function wav(frames,rate){
  const length=frames.reduce((n,a)=>n+a.length,0),input=new Float32Array(length);let offset=0;for(const f of frames){input.set(f,offset);offset+=f.length}
  const target=16000,n=Math.floor(length*target/rate),buffer=new ArrayBuffer(44+n*2),v=new DataView(buffer);
  const str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))};str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,target,true);v.setUint32(28,target*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  for(let i=0;i<n;i++){const lo=Math.floor(i*rate/target),hi=Math.min(length,Math.max(lo+1,Math.floor((i+1)*rate/target)));let sum=0;for(let j=lo;j<hi;j++)sum+=input[j];const x=Math.max(-1,Math.min(1,sum/(hi-lo)));v.setInt16(44+i*2,x<0?x*32768:x*32767,true)}
  return new Blob([buffer],{type:'audio/wav'});
 }
 // A new utterance invalidates old playback immediately; transcript requests remain
 // serialized so a slow previous chat cannot swallow the next user utterance.
 function turns({interrupt,process,onError}){
  let revision=0,queued=null,running=false,closed=false,barrier=Promise.resolve();
  async function drain(){if(running||closed)return;running=true;try{while(queued&&!closed){const item=queued;queued=null;const valid=()=>!closed&&item.revision===revision;try{await barrier;if(valid())await process(item.blob,valid)}catch(e){if(valid())onError(e)}}}finally{running=false}}
  return {start(){revision++;queued=null;barrier=Promise.resolve(interrupt()).catch(onError)},submit(blob){queued={blob,revision};drain()},cancel(){revision++;queued=null;barrier=Promise.resolve(interrupt()).catch(onError)},close(){closed=true;revision++;queued=null}};
 }
 async function listener({stream,context,onStart,onEnd,playing,onError}){
  const source=context.createMediaStreamSource(new MediaStream(stream.getAudioTracks())),sink=context.createGain();sink.gain.value=0;sink.connect(context.destination);
  let enabled=true,closed=false,node;
  const vad=segmenter({rate:context.sampleRate,onStart,onEnd:(frames,rate)=>onEnd(wav(frames,rate)),playing});
  const receive=data=>{if(enabled&&!closed)vad.push(data)};
  try{
   await context.audioWorklet.addModule('/call-audio-worklet.js?v=20261205-18');
   node=new AudioWorkletNode(context,'call-capture');node.port.onmessage=e=>receive(e.data);
  }catch{
   // Safari versions without worklet support retain the same bounded segmentation.
   node=context.createScriptProcessor(1024,1,1);node.onaudioprocess=e=>receive(new Float32Array(e.inputBuffer.getChannelData(0)));
  }
  source.connect(node);node.connect(sink);
  const changed=()=>{if(!closed&&context.state==='suspended')onError(Error('音频已暂停，请点击“恢复收听”'))};context.addEventListener('statechange',changed);
  return {mute(value){enabled=!value;vad.reset()},close(){closed=true;vad.reset();source.disconnect();node.disconnect();sink.disconnect();node.port?.close();context.removeEventListener('statechange',changed)}};
 }
 root.CallAudio={segmenter,wav,turns,listener,context:()=>new (root.AudioContext||root.webkitAudioContext)({latencyHint:'interactive'}),base64:blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)})};
})(typeof window==='undefined'?globalThis:window);
