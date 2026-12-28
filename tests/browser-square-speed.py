"""Mobile Chrome, clean cache then repeat navigation, no throttling."""
import sys,json,time
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",headless=True)
 for n in range(int(sys.argv[2]) if len(sys.argv)>2 else 3):
  ctx=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="zh-CN")
  p=ctx.new_page()
  p.on('pageerror',lambda e: print('error',str(e)[:90]))
  for mode in ['cold','repeat']:
   p.goto(sys.argv[1].rstrip('/')+'/#home',wait_until='commit')
   p.wait_for_selector('.card img',state='attached',timeout=45000)
   result=p.evaluate("""async()=>{
    const now=()=>Math.round(performance.now()),dom=now(),imgs=[...document.querySelectorAll('.card img')],visible=imgs.filter(x=>x.getBoundingClientRect().top<innerHeight);
    await Promise.all((visible.length?visible:imgs.slice(0,2)).map(x=>x.decode()));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const ready=now();await new Promise(r=>setTimeout(r,500));
    const all=performance.getEntriesByType('resource'),pictures=all.filter(e=>e.initiatorType==='img'||new URL(e.name).pathname.startsWith('/square-thumb/')),kb=a=>Math.round(a.reduce((s,e)=>s+e.transferSize,0)/1024);
    return {dom,ready,cards:imgs.length,visible:visible.length,requests:all.length,kb:kb(all),images:pictures.length,imageKB:kb(pictures),src:new URL(imgs[0].src).pathname.slice(0,65),api:all.filter(e=>e.name.includes('/api/')).map(e=>[new URL(e.name).pathname,Math.round(e.duration)])}
   }""")
   print(n,mode,json.dumps(result),flush=True)
   p.goto('about:blank')
  ctx.close()
 b.close()
