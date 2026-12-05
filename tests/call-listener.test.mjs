import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../public/call-listener.js';
const {segmenter,wav,turns}=globalThis.CallAudio;
const tick=()=>new Promise(r=>setImmediate(r));
test('local VAD ignores noise and clicks, preserves pre-roll, ends on silence and segments long speech',async()=>{
 let started=0;const completed=[];const v=segmenter({rate:16000,onStart:()=>started++,onEnd:f=>completed.push(f)});
 const feed=(value,ms)=>{for(let i=0;i<ms/20;i++)v.push(new Float32Array(320).fill(value))};
 feed(.002,2000);feed(.08,60);feed(0,1000);assert.equal(started,0);
 feed(.08,800);feed(0,1000);assert.equal(started,1);assert.equal(completed.length,1);assert.ok(completed[0].length*20>=1700);
 const bytes=await wav(completed[0],16000).arrayBuffer();assert.equal(new TextDecoder().decode(bytes.slice(0,4)),'RIFF');assert.equal(new DataView(bytes).getUint32(24,true),16000);
 feed(.08,20000);assert.ok(completed.length>=2);assert.ok(completed.every(f=>f.length*20<=19020));
 v.reset();feed(0,1000);assert.equal(completed.length,2);
});
test('barge-in uses a higher sustained threshold while playback is active',()=>{
 let count=0;const v=segmenter({rate:16000,onStart:()=>count++,onEnd(){},playing:()=>true});
 for(let i=0;i<100;i++)v.push(new Float32Array(320).fill(.02));assert.equal(count,0);
 for(let i=0;i<10;i++)v.push(new Float32Array(320).fill(.07));assert.equal(count,0);
 v.push(new Float32Array(320).fill(.07));assert.equal(count,1);
});
test('new speech suppresses stale playback while serializing the latest next utterance',async()=>{
 let release;const waiting=new Promise(r=>release=r),heard=[],played=[],errors=[];let interrupted=0;
 const t=turns({interrupt:()=>interrupted++,onError:e=>errors.push(e),process:async(blob,valid)=>{heard.push(blob);if(blob==='old')await waiting;if(valid())played.push(blob)}});
 t.start();t.submit('old');await tick();t.start();t.submit('next');await tick();assert.deepEqual(heard,['old']);release();await tick();assert.deepEqual(heard,['old','next']);assert.deepEqual(played,['next']);assert.equal(interrupted,2);assert.equal(errors.length,0);
 t.close();t.submit('closed');await tick();assert.deepEqual(played,['next']);
});
test('manual interrupt cancels pending playback even during synthesis',async()=>{
 let release;const waiting=new Promise(r=>release=r),played=[];const t=turns({interrupt(){},onError(){},process:async(_,valid)=>{await waiting;if(valid())played.push(true)}});
 t.start();t.submit('one');await tick();t.cancel();release();await tick();assert.equal(played.length,0);
});
