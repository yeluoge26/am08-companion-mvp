from playwright.sync_api import sync_playwright
import time,os,subprocess,json,hmac,hashlib,urllib.parse,tempfile,requests
token='11111:local-test'
origin='http://127.0.0.1:4299'
with tempfile.TemporaryDirectory() as tmp:
 child=subprocess.Popen(['node','server.mjs'],env={**os.environ,'DATA_DIR':tmp,'PORT':'4299','PUBLIC_ORIGIN':origin,'TELEGRAM_BOT_TOKEN':token,'TELEGRAM_POLLING':'false'})
 try:
  for _ in range(60):
   try:
    if requests.get(origin+'/api/health',timeout=1).ok:break
   except:time.sleep(.1)
  fields={'user':json.dumps({'id':1234,'first_name':'小林'}),'auth_date':str(int(time.time()))}
  fields['hash']=hmac.new(hmac.digest(b'WebAppData',token.encode(),'sha256'),'\n'.join(k+'='+fields[k] for k in sorted(fields)).encode(),hashlib.sha256).hexdigest()
  raw=urllib.parse.urlencode(fields)
  with sync_playwright() as pw:
   browser=pw.chromium.launch(channel='chrome',headless=True)
   page=browser.new_page(viewport={'width':390,'height':844})
   page.on('pageerror',lambda e:print('error',str(e)[:200]))
   page.route('https://telegram.org/js/*',lambda r:r.fulfill(body="window.Telegram={WebApp:{initData:new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'),ready(){},expand(){},onEvent(){}}}",content_type='application/javascript'))
   page.goto(origin+'/telegram?v=consent2#'+urllib.parse.urlencode({'tgWebAppData':raw,'tgWebAppVersion':'8.0','tgWebAppPlatform':'android'}))
   page.locator('a.card').first.wait_for(timeout=8000)
   assert not page.locator('#entry-accept').count()
   assert not page.evaluate("async()=> (await(await fetch('/api/me')).json()).user")
   page.locator('a.card').first.click()
   page.locator('#entry-accept').click(timeout=5000)
   page.locator('.role-consent').wait_for(state='detached',timeout=5000)
   page.locator('.square-heading').wait_for(state='detached',timeout=5000)

   me=page.evaluate("async()=> (await(await fetch('/api/me')).json()).user")
   assert me and me['role']=='user'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.goto('about:blank')
   page.context.clear_cookies(name='guest_sid')
   page.goto(origin+'/telegram?v=consent2#'+urllib.parse.urlencode({'tgWebAppData':raw,'tgWebAppVersion':'8.0','tgWebAppPlatform':'android'}))
   page.locator('a.card').first.wait_for(timeout=8000)
   assert not page.locator('#entry-accept').count()
   page.locator('a.card').first.click()
   with page.expect_response(lambda r:r.url.endswith('/api/guest/session') and r.request.method=='POST') as res:
    page.locator('#entry-accept').click(timeout=5000)
   print('returning Telegram account:',res.value.status)
   assert res.value.ok
   page.locator('.role-consent').wait_for(state='detached',timeout=4000)
   assert page.evaluate("async()=> (await(await fetch('/api/me')).json()).user.id")==me['id']
   browser.close()
 finally:
  child.terminate();child.wait()


