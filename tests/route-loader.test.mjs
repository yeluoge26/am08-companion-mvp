import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('only static route assets are prefetched, idle hints respect data saver and deduplicate',async()=>{
 const elements=[];
 const window={CandyI18n:{locale:'vi'}};
 const navigator={connection:{saveData:true}};
 const document={createElement:()=>({}),head:{append(el){elements.push(el);el.onload?.()}}};
 const manifest={scripts:{detail:'detail.js',chat:'chat.js',calls:'calls.js'},packs:{vi:{detail:'detail-vi.js',chat:'chat-vi.js'}}};
 const loader=readFileSync(new URL('../public/route-loader.js',import.meta.url),'utf8');
 runInNewContext(loader+'('+JSON.stringify(manifest)+')',{window,navigator,document,location:{hash:'#home'},setTimeout:fn=>fn(),clearTimeout(){}});
 const api=window.routeAssets;
 api.idle('home');
 assert.equal(elements.length,0);
 navigator.connection={effectiveType:'3g'};
 api.idle('profile');
 assert.equal(elements.length,0);
 navigator.connection={effectiveType:'4g',rtt:100,downlink:6};
 api.idle('home');api.idle('home');api.idle('profile');
 assert.deepEqual(elements.map(x=>x.href),['detail-vi.js','chat-vi.js']);
 assert.ok(elements.every(x=>x.rel==='prefetch'&&x.fetchPriority==='low'));
 await Promise.all([api.ensure('guest','vi'),api.ensure('chat','vi')]);
 assert.equal(elements.length,3);
 assert.equal(elements[2].src,'chat-vi.js');
});
