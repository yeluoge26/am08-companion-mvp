"""Run in a disposable local database. Never point simulated measurements at production."""
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import os, subprocess, time, socket, secrets

with TemporaryDirectory() as data, sync_playwright() as pw:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=str(sock.getsockname()[1])
    origin='http://127.0.0.1:'+port
    password=secrets.token_urlsafe(24)
    env=dict(os.environ,ALLOW_MANUAL_SETTLEMENT='true',CHECKOUT_URL='',TELEGRAM_BOT_TOKEN='1234:test-only',DATA_DIR=data,PUBLIC_ORIGIN=origin,PORT=port,HOST='127.0.0.1',
             ADMIN_EMAIL='test@example.test',ADMIN_PASSWORD=password,TELEGRAM_POLLING='true',TELEGRAM_MAIN_APP=os.getenv('TELEGRAM_MAIN_APP','false'),
             TRUST_PROXY_LOOPBACK='true',RUM_EDGE_PROXY='192.0.2.1',CF_API_TOKEN='')
    p=subprocess.Popen(['node','--import','./tests/partner-bot-fixture.mjs','server.mjs'],env=env)
    try:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        page=browser.new_page(locale='zh-CN')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.set_default_timeout(4300)
        for _ in range(80):
            if p.poll() is not None: raise RuntimeError('server exited')
            try:
                if page.request.get(origin+'/api/health').ok:break
            except Exception:time.sleep(.1)
        for country,edge in [('VN','SIN'),('VN','HKG'),('KR','ICN'),('JP','NRT')]:
            headers={'Origin':origin,'x-real-ip':'192.0.2.1','CF-IPCountry':country,'CF-Ray':'123456789abc1234-'+edge}
            r=page.request.post(origin+'/api/performance',headers=headers,data={'samples':[['home','screen',844],['profile','api',135],['chat','first',1200]]})
            assert r.ok and r.json()['country']==country,r.text()
        assert page.request.get(origin+'/api/admin/metrics').status in [401,403]
        page.goto(origin+'/admin/')
        page.fill('#admin-login [name=email]',env['ADMIN_EMAIL'])
        page.fill('#admin-login [name=password]',password)
        page.click('#admin-login button')
        page.wait_for_selector('.admin-tabs')
        import sqlite3
        page.click('[href="#admin/partners"]')
        page.click('[data-partner=create]')
        for k,v in dict(name='Partner A',email='a@partner.test',password=password,rate='12.5').items():
            page.fill('#partner-admin-form [name='+k+']',v)
        page.click('#partner-admin-form button')
        page.wait_for_selector('[data-partner=view]')
        code=page.locator('[data-partner=view]').get_attribute('data-key')
        page.click('[data-partner=view]')
        page.wait_for_selector('dialog input[readonly]')
        page.keyboard.press('Escape')
        portal=browser.new_page(locale='zh-CN',viewport={'width':390,'height':844})
        portal.set_default_timeout(5000)
        portal.on('pageerror',lambda e:errors.append(str(e)))
        portal.goto(origin+'/partner/')
        portal.fill('#login [name=email]','a@partner.test')
        portal.fill('#login [name=password]',password)
        portal.click('#login button')
        portal.wait_for_selector('#exit')
        direct=env['TELEGRAM_MAIN_APP']=='true'
        assert portal.locator('input[readonly]').count()==3+direct
        assert portal.evaluate('document.documentElement.scrollWidth<=innerWidth')
        member_context=browser.new_context()
        req=member_context.request
        def post(ctx,path,data,headers={},expected=200):
            r=ctx.post(origin+'/api/'+path,headers={'Origin':origin,**headers},data=data)
            assert r.status==expected,(path,r.status,r.text()[:160])
            return r.json()
        staff={'X-Admin-Context':'1'}
        staff['X-CSRF-Token']=page.request.get(origin+'/api/admin/me',headers=staff).json()['csrf']
        def manage(action,**data):
            return post(page.request,'admin/partners',dict(action=action,**data),staff)
        other=manage('create',email='b@partner.test',name='B',password=password,bps=500)['code']
        portal.set_default_timeout(5000)
        root=manage('create',email='top@partner.test',name='Top',password=password,bps=2500)['code']
        middle=manage('create',email='mid@partner.test',name='Mid',password=password,bps=2000,parent=root)['code']
        manage('update',code=code,bps=1250,active=True,parent=middle)
        post(page.request,'admin/partners',dict(action='update',code=other,bps=500,active=True,parent=code),staff,409)
        post(page.request,'admin/partners',dict(action='update',code=root,bps=500,active=True),staff,409)
        post(page.request,'admin/partners',dict(action='update',code=middle,bps=2000,active=True,parent=code),staff,409)
        def inspect(agent):
            return page.request.get(origin+'/api/admin/partners?code='+agent,headers=staff).json()
        portal.fill('.growth [name=source]','Newsletter')
        portal.fill('.growth [name=name]','Spring')
        portal.click('.growth form button')
        portal.wait_for_selector('.links option:nth-child(2)',state='attached')
        campaign=inspect(code)['marketing']['list'][0]
        key_campaign=campaign['id']
        portal.select_option('.links',key_campaign)
        assert portal.locator('.qr-links canvas').count()==3+direct
        assert campaign['links'][-1].endswith('?start=m_'+key_campaign)
        if direct: assert campaign['links'][2].endswith('?startapp=p_'+key_campaign)
        import cv2,base64,numpy as np
        for i,link in enumerate(campaign['links']):
            uri=portal.locator('.qr-links a').nth(i).get_attribute('href')
            png=cv2.imdecode(np.frombuffer(base64.b64decode(uri.split(',')[1]),np.uint8),0)
            decoded=cv2.QRCodeDetector().detectAndDecode(png)[0]
            if not decoded and hasattr(cv2,'QRCodeDetectorAruco'):
                decoded=cv2.QRCodeDetectorAruco().detectAndDecode(png)[0]
            assert decoded==link,(decoded,link)
        portal.click('.toggle')
        portal.wait_for_selector('.links option:nth-child(2):has-text("已暂停")',state='attached')
        assert not req.get(origin+'/r/'+key_campaign,max_redirects=0).headers.get('set-cookie')
        portal.select_option('.links',key_campaign)
        portal.click('.toggle')
        portal.wait_for_selector('.links option:nth-child(2):has-text("已暂停")',state='detached')
        portal.select_option('.links',key_campaign)
        portal.fill('.spend [name=amount]','0.50')
        portal.click('.spend button')
        portal.wait_for_selector('.growth :text("USD 0.50")')
        for c in (key_campaign,other):
            assert req.get(origin+'/r/'+c,max_redirects=0).status==302
        member=post(req,'auth/register',dict(name='User',email='user@member.test',password=password,adult=True),expected=201)
        headers={'X-CSRF-Token':member['csrf'],'Idempotency-Key':'order-1'}
        assert req.get(origin+'/api/admin/partners').status==403
        assert req.get(origin+'/api/partner/me').json()['partner']==None
        assert portal.request.get(origin+'/api/admin/partners').status in (401,403)
        member_page=member_context.new_page()
        member_page.on('pageerror',lambda error:errors.append(str(error)))
        member_page.set_default_timeout(4500)
        member_page.goto(origin+'/#settings')
        member_page.wait_for_selector('#profile-form')
        member_page.goto(origin+'/#chat')
        member_page.wait_for_selector('.chat-layout')
        member_page.goto(origin+'/#create')
        member_page.wait_for_selector('[data-action="wizard-next"]')
        visit=secrets.token_hex(16)
        role=req.get(origin+'/api/characters').json()['characters'][0]['id']
        for stage in ['visit','profile','chat','wall','shop','intent','intent']:
            post(req,'commerce/event',dict(stage=stage,visitor=visit,cid=role,plan='monthly'),headers)
        promo=post(page.request,'admin/marketing',dict(kind='first',name='Test',plan='monthly',percent=10,expires='2099-01-01'),staff)
        offer=req.get(origin+'/api/offers').json()['offers'][0]
        payload=dict(plan='monthly',visit=visit,promotion=promo['id'],amount=offer['amount'],planVersion=offer['version'])
        post(req,'orders',{**payload,'amount':1},headers,409)
        order=post(req,'orders',payload,headers,201)['order']
        assert order['amount']==899
        assert post(req,'orders',payload,headers)['order']['id']==order['id']
        post(req,'orders',payload,{**headers,'Idempotency-Key':'second'},409)
        for _ in range(2):
            post(page.request,'admin/orders/'+order['id']+'/settle',{'reason':'local only'},staff)
        def sales():return page.request.get(origin+'/api/admin/commerce',headers=staff).json()
        report=sales()
        assert report['money'][0]['gross']==order['amount'] and report['money'][0]['paid']==1
        assert [r['ordered'] for r in report['funnel']][-2:]==[1,1]
        assert report['characters'][0]['walls']==1 and report['plans'][0]['n']==1
        def summary():return portal.request.get(origin+'/api/partner/me').json()
        d=summary()
        assert d['channels'][0]['signups']==1 and len(d['entries'])==1
        amount=order['amount']*1250//10000
        assert d['balances'][0]['frozen']==amount
        assert d['marketing']['returns'][0]['earned']==amount and d['marketing']['returns'][0]['cost']==50
        row=d['marketing']['rows'][0]
        assert row['campaign']==key_campaign and row['paid']==row['signups']==row['n']==1 and not row['eligible1']
        assert inspect(middle)['balances'][0]['total']==order['amount']*750//10000
        assert inspect(root)['balances'][0]['total']==order['amount']*500//10000
        assert d['statement']['rows'][0]['closing']==amount
        assert d['statement']['lines'][0]['campaign']==key_campaign
        portal.reload()
        with portal.expect_download() as dl:
            portal.click('.csv')
        assert key_campaign in dl.value.path().read_text(encoding='utf-8-sig')

        args=dict(currency='USD',amount=amount)
        ph={'X-CSRF-Token':d['csrf']}
        post(portal.request,'partner/request',args,{},403)
        post(portal.request,'partner/request',args,ph,409)
        with sqlite3.connect(data+'/app.sqlite') as db:
            db.execute("update partner_shares set available='2000-01-01'")
            db.execute("update partner_entries set available='2000-01-01'")
        db.close()
        portal.reload()
        portal.on('dialog',lambda dialog:dialog.accept())
        portal.click('[data-currency=USD]')
        portal.wait_for_selector('[data-currency=USD]',state='detached')
        key=summary()['requests'][0]['id']
        post(portal.request,'partner/request',args,ph,409)
        post(page.request,'admin/partners',dict(action='settled',id=key,note='test-only'),staff,409)
        page.reload()
        for action in ('approved','settled'):
            page.click('[data-partner='+action+']')
            page.fill('#partner-admin-form [name=note]',action+'-test-only')
            page.click('#partner-admin-form button')
            page.wait_for_selector('[data-partner='+action+']',state='detached')
        assert summary()['balances'][0]['settled']==amount
        shares=[(code,amount)]
        for agent,addr,bps in [(middle,'mid@partner.test',750),(root,'top@partner.test',500)]:
            upper=browser.new_context().request
            post(upper,'partner/login',dict(email=addr,password=password))
            info=upper.get(origin+'/api/partner/me').json()
            assert info['partner']['code']==agent
            share=order['amount']*bps//10000
            skey=post(upper,'partner/request',dict(currency='USD',amount=share),{'X-CSRF-Token':info['csrf']},201)['id']
            manage('approved',id=skey,note='local approval')
            manage('settled',id=skey,note='local-receipt-'+agent)
            shares.append((agent,share))
        assert sum(v for c,v in shares)<=order['amount']*2500//10000
        for agent,v in shares:
            item=inspect(agent)
            assert item['balances'][0]['available']==item['statement']['rows'][0]['closing']==0
            assert item['balances'][0]['settled']==v
        print('Local order in minor units',order['amount'],'L1/L2/L3', [v for c,v in reversed(shares)])
        post(page.request,'admin/orders/'+order['id']+'/refund',dict(reason='test refund',reference='local-1',confirmExternal=True),staff)
        for agent,v in shares:
            item=inspect(agent)
            st=item['statement']['rows'][0]
            assert st['earned']==st['settled']==v
            assert st['refunds']==st['closing']==item['balances'][0]['available']==-v
            assert len(item['statement']['lines'])==3
        assert summary()['balances'][0]['available']==-amount
        assert all(inspect(c)['balances'][0]['total']==0 for c in [root,middle])
        assert summary()['marketing']['returns'][0]['earned']==0
        st=summary()['statement']['rows'][0]
        assert sales()['money'][0]['refunds']==order['amount']
        promo_stats=page.request.get(origin+'/api/admin/marketing',headers=staff).json()['campaigns'][0]['sales'][0]
        assert promo_stats['settled']==promo_stats['refunds']==1 and promo_stats['net']==0
        assert not req.get(origin+'/api/offers').json()['offers']
        assert st['closing']==-amount and st['settled']==amount and st['refunds']==-amount
        import hmac,hashlib,urllib.parse,json
        def launch(ref,tid=170):
            fields=dict(user=json.dumps(dict(id=tid,first_name='Sample')),auth_date=str(int(time.time())))
            if ref:fields['start_param']='p_'+ref
            key=hmac.digest(b'WebAppData',env['TELEGRAM_BOT_TOKEN'].encode(),'sha256')
            fields['hash']=hmac.new(key,chr(10).join(k+'='+fields[k] for k in sorted(fields)).encode(),hashlib.sha256).hexdigest()
            return urllib.parse.urlencode(fields)
        mini=browser.new_context().request
        post(mini,'telegram/login',dict(initData=launch(key_campaign),existingOnly=True))
        post(mini,'telegram/login',dict(initData=launch(other),adult=True))
        assert summary()['channels'][2]['signups']==1
        assert any(x['campaign']==key_campaign and x['platform']=='mini' and x['signups']==1 for x in summary()['marketing']['rows'])
        from pathlib import Path
        def bot_start(tid,payload):
            return dict(chat=dict(id=tid,type='private'),text='/start '+payload,**{'from':dict(id=tid,first_name='Local')})
        events=[]
        def deliver(event):
            events.append(dict(update_id=len(events)+1,**event))
            tmp=Path(data)/'updates.tmp'
            tmp.write_text(json.dumps(events))
            tmp.replace(Path(data)/'updates.json')
            for _ in range(100):
                with sqlite3.connect(data+'/app.sqlite') as con:
                    row=con.execute("select offset from telegram_cursor where bot='1234'").fetchone()
                con.close()
                if row and row[0]>len(events):return
                time.sleep(.05)
            raise AssertionError('Bot update was not committed')
        msg=bot_start(171,'p_'+key_campaign)
        deliver(dict(message=msg))
        deliver(dict(callback_query={'id':'1','data':'adult','from':msg['from'],'message':msg}))
        assert summary()['channels'][1]['signups']==1
        deliver(dict(message=bot_start(171,'p_'+other)))
        assert inspect(other)['channels'][1]['visits']==0
        deliver(dict(message=bot_start(172,'m_'+key_campaign)))
        response=json.loads((Path(data)/'reply-172.json').read_text(encoding='utf8'))
        link=response['reply_markup']['inline_keyboard'][0][0]['web_app']['url']
        assert link.startswith(origin+'/telegram?') and 'launch=' in link
        browser_mini=browser.new_page(viewport={'width':390,'height':844})
        browser_mini.route('https://telegram.org/js/*',lambda r:r.fulfill(body="window.Telegram={WebApp:{initData:new URLSearchParams(location.hash.slice(1)).get('tgWebAppData'),ready(){},expand(){},onEvent(){}}}",content_type='application/javascript'))
        browser_mini.goto(link+'#'+urllib.parse.urlencode({'tgWebAppData':launch(None,172)}))
        browser_mini.locator('a.card').first.wait_for(timeout=6000)
        assert summary()['channels'][2]['visits']==2
        assert summary()['channels'][2]['signups']==1
        browser_mini.locator('a.card').first.click()
        with browser_mini.expect_response(lambda r:r.url.endswith('/api/telegram/login') and r.request.method=='POST', timeout=5000) as accepted:
            browser_mini.locator('#entry-accept').click(timeout=5000)
        assert accepted.value.ok,accepted.value.status
        browser_mini.locator('.role-consent').wait_for(state='detached',timeout=4000)
        assert summary()['channels'][2]['signups']==2
        assert all(x['signups']==0 for x in inspect(other)['channels'])
        print('PASS Bot, Mini button, signed direct launch and existing-account protection')
        unused=browser.new_context().request
        assert unused.get(origin+'/r/'+key_campaign,max_redirects=0).status==302
        post(unused,'auth/register',dict(name='Self',email='a@partner.test',password=password,adult=True),expected=201)
        assert summary()['channels'][0]['signups']==1
        page.reload()
        page.click('[data-partner=reviewFlag]')
        page.fill('#partner-admin-form [name=note]','verified self referral blocked')
        page.click('#partner-admin-form button')
        page.wait_for_selector('[data-partner=reviewFlag]',state='detached')
        assert 'verified self referral blocked' in page.inner_text('body')
        for i,agent in enumerate((root,middle,code)):
            web=browser.new_context().request
            before=inspect(agent)['channels'][0]['signups']
            assert web.get(origin+'/r/'+agent,max_redirects=0).status==302
            assert web.get(origin+'/r/'+other,max_redirects=0).status==302
            post(web,'auth/register',dict(name='Web',email=f'web{i}@member.test',password=password,adult=True),expected=201)
            assert inspect(agent)['channels'][0]['signups']==before+1
            assert inspect(other)['channels'][0]['signups']==0
        manage('update',code=code,bps=1250,active=False)
        assert not summary()['partner']
        assert not errors,errors
        print('PASS isolated portal, first touch, order, freeze, request, approval, settlement, refund, suspension')
        browser.close()
    finally:
        p.terminate()
        p.wait()
