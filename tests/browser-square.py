"""Guest-only mobile smoke test. Use --accept only for an authorized adult test session."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,locale='zh-CN')
    page.set_default_timeout(9000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(sys.argv[1].rstrip("/")+"/#home",wait_until="domcontentloaded")
    cards=page.locator("#square-results .card")
    cards.nth(17).wait_for()
    assert cards.count()==18
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert cards.first.locator("img").get_attribute("src").startswith("/square-thumb/")
    first=cards.first.inner_text()
    name=cards.first.locator("h3 span").inner_text()
    cards.last.scroll_into_view_if_needed()
    page.locator(".square-pagination").scroll_into_view_if_needed()
    cards.nth(35).wait_for()
    assert len(set(cards.evaluate_all("xs=>xs.map(x=>x.dataset.character)")))==36
    page.locator('[data-step="-1"]').evaluate("el=>el.click()")
    page.locator('.square-pagination span',has_text="1 /").first.wait_for()
    assert cards.count()==18 and first==cards.first.inner_text()
    page.locator('[data-step="1"]').evaluate("el=>el.click()")
    page.locator('.square-pagination span',has_text="2 /").first.wait_for()
    assert first!=cards.first.inner_text()
    page.locator("#character-search").fill(name)
    page.locator(".square-pagination",has_text="1 / 1").wait_for()
    assert cards.first.locator("h3 span").inner_text()==name
    page.locator("#character-search").fill("")
    cards.nth(17).wait_for()
    page.locator(".filters-toggle").click()
    page.select_option("#visual-filter","Anime")
    page.locator("#square-results .card-badge").first.filter(has_text="动漫").wait_for()
    cards.first.click()
    page.locator("#entry-accept").wait_for()
    if "--accept" in sys.argv:
        page.locator("#entry-accept").click()
        page.locator(".role-summary h1").wait_for()
    assert not errors,errors
    print("Mobile pagination, scrolling, search, filter, age gate OK")
    browser.close()
