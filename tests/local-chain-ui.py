import os,time,secrets,sys,io
sys.path.insert(0,'data/chain-lab/python')
import zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright
origin=os.environ['PUBLIC_ORIGIN']
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',headless=True)
 admin=browser.new_page()
 for _ in range(60):
  try:
   admin.goto(origin+'/admin/')
   break
  except Exception: time.sleep(.25)
 admin.set_default_timeout(7000)
 admin.fill('#admin-login [name=email]',os.environ['ADMIN_EMAIL'])
 admin.fill('#admin-login [name=password]',os.environ['ADMIN_PASSWORD'])
 admin.click('#admin-login button')
 admin.wait_for_selector('.admin-tabs')
 staff={'X-Admin-Context':'1','Origin':origin}
 staff['X-CSRF-Token']=admin.request.get(origin+'/api/admin/me',headers=staff).json()['csrf']
 config=admin.request.get(origin+'/api/admin/config',headers=staff).json()['config']
 assert admin.request.put(origin+'/api/admin/config',headers=staff,data={**config,'betaMode':True}).ok
 admin.click('[href="#admin/payments"]')
 import json
 pools=json.loads(os.environ["POOLS"])
 def report():
  return admin.request.get(origin+'/api/admin/payments',headers=staff).json()
 for chain,addresses in pools.items():
  f=admin.locator('[data-pool="'+chain+'"]')
  f.locator('textarea').fill(chr(10).join(addresses))
  with admin.expect_response(lambda r:'/api/admin/payments' in r.url and r.request.method=='POST') as req:
   f.locator('button').click()
  assert req.value.ok,req.value.text()
  admin.wait_for_selector('text='+addresses[0][:11])
 assert len(report()['pool'])==10
 shop=browser.new_page(locale='zh-CN',viewport={'width':390,'height':844})
 shop.set_default_timeout(7000)
 shop.on("response",lambda r:print(r.status,r.text()[:150]) if '/payments' in r.url and r.status>=400 else None)
 shop.on("pageerror",lambda e:print(str(e)))
 shop.goto(origin+'/#register/beta')
 shop.fill('#auth-form [name=name]','Tester')
 shop.fill('#auth-form [name=email]',secrets.token_hex(6)+'@example.test')
 shop.fill('#auth-form [name=password]',secrets.token_urlsafe(24))
 shop.check('#auth-form [name=adult]')
 shop.click('#auth-form button[type=submit]')
 shop.wait_for_selector('#beta-redeem')
 def me():return shop.request.get(origin+'/api/me').json()
 start=me()['balance']
 for chain in ['bsc','tron']:
  shop.goto(origin+('/#beta/tokens' if chain=='bsc' else '/#beta'))
  shop.wait_for_selector('[data-plan="credits-300"]' if chain=='bsc' else '[data-plan="monthly"]')
  shop.locator('.pay-flow select').first.select_option(chain)

  shop.locator('.pay-flow select').first.locator('..').locator('button').click()
  time.sleep(.4)

  shop.wait_for_selector('payment-qr canvas')
  assert not shop.locator('[name=tx]').count()
  i=shop.request.get(origin+'/api/payments').json()['invoice']
  assert i['chain']==chain
  shop.wait_for_function("()=>{const r=document.querySelector('payment-qr canvas').getBoundingClientRect();return r.top>70&&r.bottom<innerHeight-80}")
  png=shop.locator('payment-qr canvas').screenshot(path='data/chain-lab/'+chain+'.png')
  decoded=zxingcpp.read_barcode(Image.open(io.BytesIO(png))).text
  assert decoded==i['address']
  assert shop.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert i['address'].lower()==pools[chain][0].lower()
  assert i['units']%10000==0
  if chain=='tron':
   import sqlite3
   with sqlite3.connect(os.path.join(os.environ["DATA_DIR"],'app.sqlite')) as db:
    db.execute("UPDATE usdt_invoices SET created=strftime('%Y-%m-%dT%H:%M:%fZ','now','-16 minutes'),expires=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute') WHERE oid=?",(i['oid'],))
  print('send',chain,i['address'],i['units'])
  tx=input()
  shop.wait_for_selector('payment-qr',state='detached',timeout=20000)
  for _ in range(20):
   if any(x['oid']==i['oid'] and x['status']=='paid' for x in report()['invoices']):break
   time.sleep(.5)
  assert any(x['oid']==i['oid'] and x['status']=='paid' and x['tx']==tx for x in report()['invoices'])
  if chain=='bsc':assert me()['balance']==start+300
  else:assert me()['subscription']['status']=='active'
  print('PASS',chain,'auto',tx)
 shop.goto(origin+'/#beta/tokens')
 shop.wait_for_selector('[data-plan="credits-300"]')
 shop.locator('.pay-flow select').first.select_option('bsc')
 shop.locator('.pay-flow select').first.locator('..').locator('button').click()
 shop.wait_for_selector('payment-qr canvas')
 i=shop.request.get(origin+'/api/payments').json()['invoice']
 assert i['address'].lower()==pools['bsc'][1].lower() and i['units']==2980000
 print('send','bsc',i['address'],2990000)
 tx=input()
 for _ in range(15):
  if any(x['tx']==tx for x in report()['transfers']):break
  time.sleep(.4)
 from PIL import ImageDraw,ImageFont
 receipt=Image.new('RGB',(1800,260),'white')
 draw=ImageDraw.Draw(receipt)
 draw.text((40,40),'Payment receipt     2.99 USDT',fill='black',font=ImageFont.truetype('arial.ttf',40))
 draw.text((40,135),tx,fill='black',font=ImageFont.truetype('consolab.ttf',44))
 data=io.BytesIO()
 receipt.save(data,format="PNG")
 f=shop.locator('[data-receipt]').first
 f.locator('..').locator('summary').click()
 f.locator('input').set_input_files(dict(name='receipt.png',mimeType='image/png',buffer=data.getvalue()))
 with shop.expect_response(lambda r:'/api/payments' in r.url and r.request.method=='POST',timeout=30000) as req:
  f.locator('button').click()
 assert req.value.ok,req.value.text()
 c=report()['claims'][0]
 print('OCR',c['hint'],tx)
 assert c['hint']==tx
 assert report()['invoices'][0]['status']=='pending'
 admin.reload()
 case=admin.locator('[data-case]').first
 case.locator('[value=previewReceipt]').click()
 case.locator('img').wait_for()
 case.locator('[name=note]').fill('Confirmed on-chain overpayment')
 with admin.expect_response(lambda r:'/api/admin/payments' in r.url and r.request.method=='POST') as req:
  case.locator('[value=approve]').click()
 assert req.value.ok,req.value.text()
 balance=me()['balance']
 assert report()['invoices'][0]['status']=='paid'
 again=admin.request.post(origin+'/api/admin/payments',headers=staff,data=dict(action='approve',cid=c['cid'],tx=tx,note='repeat'))
 assert again.ok and again.json()['status']=='paid' and me()['balance']==balance
 print('PASS OCR, finance review and idempotent approval')
