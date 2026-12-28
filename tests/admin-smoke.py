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
        links=page.locator('.admin-tabs a').evaluate_all('xs=>xs.map(a=>a.hash)')
        assert '#admin/metrics' in links
        assert '#admin/partners' in links and len(links)>=26
        for link in links:
            page.evaluate('hash=>location.hash=hash',link)
            try:
                page.wait_for_selector('.admin-tabs a.active[href="'+link+'"]')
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
