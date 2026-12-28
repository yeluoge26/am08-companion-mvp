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
             ADMIN_EMAIL='test@example.test',ADMIN_PASSWORD=password,TELEGRAM_POLLING='false',
             TRUST_PROXY_LOOPBACK='true',RUM_EDGE_PROXY='192.0.2.1',CF_API_TOKEN='')
    p=subprocess.Popen(['node','server.mjs'],env=env)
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
        portal.on('pageerror',lambda e:errors.append(str(e)))
        portal.goto(origin+'/partner/')
        portal.fill('#login [name=email]','a@partner.test')
        portal.fill('#login [name=password]',password)
        portal.click('#login button')
        portal.wait_for_selector('#exit')
        assert portal.locator('input[readonly]').count()==3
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
        for c in (code,other):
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
        order=post(req,'orders',{'plan':'monthly'},headers,201)['order']
        for _ in range(2):
            post(page.request,'admin/orders/'+order['id']+'/settle',{'reason':'local only'},staff)
        def summary():return portal.request.get(origin+'/api/partner/me').json()
        d=summary()
        assert d['channels'][0]['signups']==1 and len(d['entries'])==1
        amount=order['amount']*1250//10000
        assert d['balances'][0]['frozen']==amount
        args=dict(currency='USD',amount=amount)
        ph={'X-CSRF-Token':d['csrf']}
        post(portal.request,'partner/request',args,{},403)
        post(portal.request,'partner/request',args,ph,409)
        with sqlite3.connect(data+'/app.sqlite') as db:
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
        post(page.request,'admin/orders/'+order['id']+'/refund',dict(reason='test refund',reference='local-1',confirmExternal=True),staff)
        assert summary()['balances'][0]['available']==-amount
        import hmac,hashlib,urllib.parse,json
        def launch(ref):
            fields=dict(start_param='p_'+ref,user=json.dumps(dict(id=170,first_name='Sample')),auth_date=str(int(time.time())))
            key=hmac.digest(b'WebAppData',env['TELEGRAM_BOT_TOKEN'].encode(),'sha256')
            fields['hash']=hmac.new(key,chr(10).join(k+'='+fields[k] for k in sorted(fields)).encode(),hashlib.sha256).hexdigest()
            return urllib.parse.urlencode(fields)
        mini=browser.new_context().request
        post(mini,'telegram/login',dict(initData=launch(code),existingOnly=True))
        post(mini,'telegram/login',dict(initData=launch(other),adult=True))
        assert summary()['channels'][2]['signups']==1
        manage('update',code=code,bps=1250,active=False)
        assert not summary()['partner']
        assert not errors,errors
        print('PASS isolated portal, first touch, order, freeze, request, approval, settlement, refund, suspension')
        browser.close()
    finally:
        p.terminate()
        p.wait()
