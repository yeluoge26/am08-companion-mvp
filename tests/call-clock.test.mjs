import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('call countdown follows server time despite a fast or changed device clock',()=>{
 let wall=Date.parse('2026-12-05T00:00:00Z')+750,monotonic=100;
 class DeviceDate extends Date {static now(){return wall}}
 const sandbox={window:{},Date:DeviceDate,performance:{now:()=>monotonic}};
 vm.runInNewContext(readFileSync(new URL('../public/digital-human.js',import.meta.url),'utf8'),sandbox);
 const clock=sandbox.window.createCallClock();const server=Date.parse('2026-12-05T00:00:00Z');
 clock.sync({serverTime:new Date(server).toISOString()});assert.equal(clock.now(),server);
 monotonic+=9250;wall+=3600000;assert.equal(clock.now(),server+9250);assert.ok(clock.now()<server+10000);
 monotonic+=750;assert.equal(clock.now(),server+10000);
 clock.sync({serverTime:'invalid'});assert.equal(clock.now(),server+10000);
});
