"""Measure guest mobile cold opens and in-app route changes. One test session only."""
import json,sys,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright

origin=sys.argv[1].rstrip('/')
count=int(sys.argv[2])
state=Path(sys.argv[3]) if len(sys.argv)>3 and not sys.argv[3].startswith("--") else None
latency=int(os.environ.get('PERF_LATENCY_MS','150'))
language=os.environ.get('PERF_LOCALE','zh-CN')
def net(ctx,p):
    client=ctx.new_cdp_session(p)
    client.send('Network.enable')
    client.send('Network.emulateNetworkConditions',dict(offline=False,latency=latency,downloadThroughput=500000,uploadThroughput=125000,connectionType='cellular4g'))
    client.send('Emulation.setCPUThrottlingRate',dict(rate=2))

ready="""async kind=>{
 const frame=()=>new Promise(r=>requestAnimationFrame(r));
 const sel={home:'#square-results .card img',profile:'.role-summary h1',guest:'#guest-message-form textarea'}[kind];
 while(!document.querySelector(sel)){
   if(performance.now()>30000||document.querySelector('.error-page,#entry-accept'))throw Error(kind+' unavailable');
   await frame();
 }
 const dom=performance.now();
 if(kind==='guest'&&(!document.querySelector('#guest-messages')?.textContent.trim()||document.querySelector(sel).disabled))throw Error('chat not ready');
 const images=Array.from(document.querySelectorAll({home:sel,profile:'.role-cover',guest:'.info-portrait'}[kind])).filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().top<innerHeight);
 if(!images.length&&kind!=='guest')throw Error('no visible images');
 await Promise.all(images.map(e=>e.decode()));await frame();await frame();
 const ms=performance.now();
 return [Math.round(dom),Math.round(ms),images.length,Math.round(performance.getEntriesByType('resource').filter(r=>r.responseEnd<=ms).reduce((a,r)=>a+r.transferSize,0)/1024)]
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    opts=dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,locale=language)
    auth=state.read_text() if state and state.exists() else None
    if auth:
        snapshot=json.loads(auth)
        snapshot['cookies']=[c for c in snapshot['cookies'] if c['name']!='am08_locale']
        auth=json.dumps(snapshot)
    c=b.new_context(**opts,storage_state=json.loads(auth) if auth else None)
    page=c.new_page()
    page.goto(origin+'/#home',wait_until='domcontentloaded')
    href=page.locator('#square-results .card').first.get_attribute('href')
    cid=href.split('/')[-1]
    if '--accept' in sys.argv and not auth:
        page.goto(origin+'/'+href)
        page.locator('#entry-accept').wait_for()
        with page.expect_response(lambda r:r.url.endswith('/api/guest/session') and r.request.method=='POST') as event:
            page.click('#entry-accept')
        print("guest session",event.value.status)
        if event.value.ok:
            auth=json.dumps(c.storage_state())
            if state:
                with os.fdopen(os.open(state,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),"w") as f:f.write(auth)
    c.close()
    routes={'home':'#home'}
    if auth:routes.update(profile=href,guest='#guest/'+cid)
    print('routes',list(routes),cid)
    for n in range(count):
        for kind,route in routes.items():
            ctx=b.new_context(**opts,storage_state=json.loads(auth) if auth else None)
            p=ctx.new_page()
            net(ctx,p)
            p.goto(origin+'/'+route,wait_until='commit')
            print(n,kind,*p.evaluate(ready,kind),flush=True)
            if n==0:
                print('resources',kind,p.evaluate("""performance.getEntries().filter(r=>r.entryType==='resource'||r.entryType==='navigation').slice(0,14).map(r=>[new URL(r.name).pathname.slice(0,20),Math.round(r.startTime),Math.round(r.responseEnd),Math.round(r.transferSize/1024)])"""))
            if kind=='home' and auth:
                for k in ['profile','guest']:
                    start=p.evaluate("url=>{const t=performance.now();location.hash=url;return t}",routes[k])
                    data=p.evaluate(ready,k)
                    print(n,'nav-'+k,round(data[1]-start),flush=True)
            ctx.close()
    b.close()
