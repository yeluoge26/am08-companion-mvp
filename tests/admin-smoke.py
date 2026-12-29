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
    env=dict(os.environ,DATA_DIR=data,PUBLIC_ORIGIN=origin,PORT=port,HOST='127.0.0.1',
             ADMIN_EMAIL='test@example.test',ADMIN_PASSWORD=password,TELEGRAM_POLLING='false',
             TRUST_PROXY_LOOPBACK='true',RUM_EDGE_PROXY='192.0.2.1',CF_API_TOKEN='')
    env.update(USDT_TRON_ADDRESSES='',USDT_ETHEREUM_ADDRESSES='0x'+'42'*20,USDT_ETHEREUM_RPC='https://test.invalid')
    p=subprocess.Popen(['node','--import','./tests/receipt-fixture.mjs','server.mjs'],env=env)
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
        links=page.locator('.admin-tabs a').evaluate_all('xs=>xs.map(a=>a.hash)')
        assert '#admin/metrics' in links and '#admin/commerce' in links
        staff={'X-Admin-Context':'1','Origin':origin}
        staff['X-CSRF-Token']=page.request.get(origin+'/api/admin/me',headers=staff).json()['csrf']
        config=page.request.get(origin+'/api/admin/config',headers=staff).json()['config']
        assert page.request.put(origin+'/api/admin/config',headers=staff,data={**config,'betaMode':True}).ok
        page.click('[href="#admin/marketing"]')
        page.wait_for_selector('#promo-form')
        def campaign(kind,name):
            page.select_option('#promo-form [name=kind]',kind)
            page.fill('#promo-form [name=name]',name)
            page.select_option('#promo-form [name=plan]','monthly')
            page.fill('#promo-form [name=expires]','2099-01-01T00:00')
            if kind=='coupon':
                page.fill('#promo-form [name=percent]','25')
                page.fill('#promo-form [name=code]','NEW25')
            page.click('#promo-form button')
            page.wait_for_selector('tr:has-text("'+name+'")')
        campaign('first','First test')
        campaign('coupon','Coupon test')
        campaign('recall','Return test')
        page.check('.push-rule [name=enabled]')
        page.fill('.push-rule [name=cooldown]','10')
        page.click('.push-rule button')
        page.wait_for_selector('.push-rule [name=cooldown][value="10"]',state='attached')
        assert page.locator('.push-rule [name=enabled]').is_checked()
        assert not page.locator('#promo-error').inner_text()
        shop=browser.new_page(locale='zh-CN',viewport={'width':390,'height':844})
        shop.on('pageerror',lambda error:errors.append(str(error)))
        shop.set_default_timeout(5000)
        assert shop.request.get(origin+'/api/admin/commerce').status in (401,403)
        shop.goto(origin+'/#beta')
        shop.wait_for_selector('.shop-panel')
        assert shop.locator('.shop-panel [data-action=interest]').count()==3
        assert shop.locator('a[href="#register/beta"]').count()==1
        shop.click('.shop-panel a[href="#beta/tokens"]')
        shop.wait_for_selector('[data-plan="credits-300"]')
        assert shop.evaluate('document.documentElement.scrollWidth<=innerWidth')
        shop.click('[data-plan="credits-300"]')
        shop.wait_for_selector('#modal[open]')
        assert not shop.locator('[data-action=create-order]').count()
        def sales():return page.request.get(origin+'/api/admin/commerce',headers=staff).json()
        report=sales()
        assert report['orders']==0 and report['money']==[] and report['plans'][0]['n']==1,report
        assert report['funnel'][4]['total']==1 and report['funnel'][5]['ordered']==0
        assert shop.request.post(origin+'/api/commerce/event',headers={'Origin':origin},data={'stage':'paid','visitor':'x'*32}).status==400
        assert page.request.get(origin+'/api/admin/commerce?from=2020-01-01',headers=staff).status==400
        shop.keyboard.press('Escape')
        shop.click('a[href="#register/beta"]')
        shop.fill('#auth-form [name=name]','Tester')
        shop.fill('#auth-form [name=email]','buyer@example.test')
        shop.fill('#auth-form [name=password]',secrets.token_urlsafe(24))
        shop.check('#auth-form [name=adult]')
        shop.click('#auth-form button[type=submit]')
        shop.wait_for_selector('#beta-redeem')
        assert shop.url.endswith('#beta') and sales()['registrations']==1
        assert sales()['acquisition'][-1]['total']==1
        assert sales()['acquisition'][-1]['ordered']==0
        user={'Origin':origin,'X-CSRF-Token':shop.request.get(origin+'/api/me').json()['csrf']}
        assert shop.request.get(origin+'/api/admin/marketing').status==403
        assert shop.request.post(origin+'/api/admin/marketing',headers=user,data={}).status==403
        assert shop.request.get(origin+'/api/offers').json()['offers'][0]['amount']==899
        shop.fill('#claim-promo input','new25')
        shop.click('#claim-promo button')
        shop.wait_for_selector('[data-plan=monthly][data-amount="749"]')
        shop.click('[data-plan=monthly]')
        shop.wait_for_selector('#modal[open]')
        shop.keyboard.press('Escape')
        c=next(c for c in page.request.get(origin+'/api/admin/marketing',headers=staff).json()['campaigns'] if c['kind']=='coupon')
        assert c['claimed']==c['viewed']==c['interest']==1 and not c['sales'],c
        page.click('tr:has-text("Coupon test") button')
        page.wait_for_selector('tr:has-text("Coupon test") [data-next=true]')
        assert shop.request.get(origin+'/api/offers').json()['offers'][0]['amount']==899
        role=shop.request.get(origin+'/api/characters').json()['characters'][0]['id']
        conversation=shop.request.post(origin+'/api/conversations',headers=user,data={'characterId':role}).json()['conversation']
        # Exercise the quota UI without charging a provider or consuming production quota.
        shop.route('**/api/conversations/*/messages',lambda r:r.fulfill(status=402,json={'error':'trial ended'}))
        shop.goto(origin+'/#chat/'+conversation['id'])
        shop.wait_for_selector('#entry-accept, #message-form textarea')
        if shop.locator('#entry-accept').count():shop.click('#entry-accept')
        shop.fill('#message-form textarea','Test')
        shop.click('#message-form button')
        shop.click('#modal a[href="#beta"]')
        shop.wait_for_selector('.shop-panel')
        for _ in range(30):
            if any(x['id']==role and x['walls']==1 and x['opens']==1 for x in sales()['characters']):break
            time.sleep(.1)
        else:raise AssertionError('chat or quota event missing')
        page.click('[href="#admin/payments"]')
        page.select_option('.payment-admin [name=plan]','credits-300')
        page.click('[value=issue]')
        page.wait_for_selector('.payment-admin textarea:not([hidden])')
        cid,code=page.locator('.payment-admin textarea').input_value().split()
        assert shop.request.post(origin+'/api/payments',data=dict(action='preview',code=code),headers=user).status==400
        page.reload()
        page.wait_for_selector('[name=sale]')
        page.fill('[name=sale]','OFFLINE-TEST-1')
        page.click('[value=activate]')
        page.wait_for_selector('[name=sale]',state='detached')
        assert shop.request.get(origin+'/api/admin/payments').status==403
        before=shop.request.get(origin+'/api/me').json()['balance']
        shop.goto(origin+'/#redeem')
        shop.wait_for_selector('.shop-panel',state='detached')
        shop.wait_for_selector('.pay-flow [name=code]')
        assert not shop.locator('[name=chain], [name=tx]').count()
        shop.fill('.pay-flow [name=code]',code)
        shop.click('.pay-flow button.btn')
        shop.click('#confirm-prepaid')
        shop.wait_for_selector('#confirm-prepaid',state='hidden')
        assert shop.request.get(origin+'/api/me').json()['balance']==before+300
        assert shop.request.post(origin+'/api/payments',data=dict(action='redeem',code=code,tail=code.replace('-','')[-6:]),headers=user).json()['duplicate']
        assert shop.request.get(origin+'/api/me').json()['balance']==before+300
        assert shop.request.post(origin+'/api/payments',data=dict(action='invoice',chain='tron',plan='monthly'),headers=user).status==409
        def pay(data):
            response=shop.request.post(origin+'/api/payments',data=data,headers=user)
            assert response.ok,response.status
            return response.json()
        def finance(data):
            response=page.request.post(origin+'/api/admin/payments',data=data,headers=staff)
            assert response.ok,response.status
            return response.json()
        membership=finance(dict(action='issue',plan='monthly',count=1,days=30))['cards'][0]
        finance(dict(action='activate',id=membership['id'],sale='OFFLINE-TEST-2'))
        preview=pay(dict(action='preview',code=membership['code']))
        pay(dict(action='redeem',code=membership['code'],tail=preview['tail']))
        me=shop.request.get(origin+'/api/me').json()
        assert me['balance']==before+400 and me['subscription']['status']=='active'
        invoice=pay(dict(action='invoice',chain='ethereum',plan='credits-300',planVersion=1,amount=299))
        assert invoice['units']==2990000 and invoice['chain']=='ethereum'
        assert pay(dict(action='verify',oid=invoice['oid'],tx='3'*64))['status']=='confirmed'
        assert shop.request.get(origin+'/api/me').json()['balance']==before+700
        assert all(x['remaining']==0 for x in shop.request.get(origin+'/api/payments').json()['networks'])
        assert sales()['money'][0]['gross']==1597
        shop.close()
        assert '#admin/partners' in links and len(links)>=26
        for link in links:
            page.evaluate('hash=>location.hash=hash',link)
            try:
                page.wait_for_selector('.admin-tabs a.active[href="'+link+'"]')
                if link=='#admin/commerce':
                    page.wait_for_selector('#commerce-search')
                    assert '300' in page.inner_text('.admin-workspace')
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    page.set_viewport_size({'width':1280,'height':800})
                if link=='#admin/metrics':
                    assert '850 ms' in page.inner_text('#rum-results')
                    page.select_option('#rum-page','chat')
                    page.select_option('#rum-country','VN')
                    assert '1200 ms' in page.inner_text('#rum-results table')
                    assert '850 ms' not in page.inner_text('#rum-results table')
                    assert 'ICN' not in page.inner_text('#rum-results table')
                    page.set_viewport_size({'width':390,'height':844})
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    page.click('#ops-toggle')
                    page.fill('#ops-menu input','zzzzzz-not-an-item')
                    assert page.locator('#ops-menu a:visible').count()==0
                    page.fill('#ops-menu input','')
                    assert page.locator('#ops-menu a:visible').count()==len(links)
                    page.click('#ops-toggle')
                    page.set_viewport_size({'width':1280,'height':800})
                print('OK',link)
            except Exception as e:
                print('FAIL',link,page.locator('body').inner_text()[-130:])
                errors.append(str(e)[:150])
        browser.close()
        assert not errors,errors
    finally:
        p.terminate()
        p.wait()
