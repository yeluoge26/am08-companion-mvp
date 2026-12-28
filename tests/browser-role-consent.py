"""Run with python tests/browser-role-consent.py http://127.0.0.1:4180 against a running AM08."""
import sys
from playwright.sync_api import sync_playwright

origin = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True)
    for width, height, lang in [(375, 680, 'zh-CN'), (1366, 820, 'en')]:
        page = browser.new_page(locale=lang, viewport={'width': width, 'height': height})
        page.set_default_timeout(15000)
        page.route('**/assets/**', lambda route: route.abort())
        posts = []
        page.on('request', lambda r: posts.append(r.url) if r.method == 'POST' and r.url.endswith('/api/guest/session') else None)
        page.goto(origin + '/#home', wait_until='domcontentloaded')
        cards = page.locator('a.card[data-character]')
        cards.first.wait_for()
        assert not page.locator('#entry-accept').count() and not posts
        target = cards.first.get_attribute('href')
        cards.first.click()
        page.locator('#entry-decline').click()
        page.wait_for_url('**/#home', wait_until='commit')
        assert not posts
        cards.first.click()
        page.locator('#entry-accept').click()
        page.locator('a[href="#home"]').first.wait_for(state='attached')
        page.locator('.role-consent').wait_for(state='detached')
        page.locator('.square-heading').wait_for(state='detached')
        assert page.url.endswith(target) and len(posts) == 1
        page.goto(origin + '/#home', wait_until='commit')
        cards.first.wait_for()
        cards.nth(1).click()
        page.locator('.square-heading').wait_for(state='detached')
        assert not page.locator('#entry-accept').count() and len(posts) == 1
        page.reload(wait_until='domcontentloaded')
        page.locator('[data-action="start-chat"],a[href^="#guest/"]').first.wait_for(state='attached')
        assert not page.locator('#entry-accept').count()
        fresh = browser.new_page(locale=lang)
        fresh.route('**/assets/**', lambda route: route.abort())
        fresh.goto(origin + '/' + target, wait_until='domcontentloaded')
        fresh.locator('#entry-accept').wait_for()
        assert not fresh.locator('[data-action="start-chat"]').count()
        fresh.keyboard.press('Escape')
        fresh.locator('a.card').first.wait_for()
        print(width, lang, 'home, decline, accept, second role, reload, direct link OK')
        fresh.close()
        page.close()
    browser.close()
