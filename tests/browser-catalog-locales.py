"""Check a running production catalogue with Chrome. No account or chat writes."""
import sys,re
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',headless=True)
 page=browser.new_page(viewport={'width':390,'height':844})
 page.route('**/assets/**',lambda r:r.abort())
 page.goto(sys.argv[1].rstrip('/')+'/#home',wait_until='domcontentloaded')
 page.locator('.square-heading').wait_for()
 for lang,name in [('en',"Chronicle of Azure Clouds in Chang'an"),('vi','Trường An Thanh Vân Lục'),('ja','長安青雲録'),('ko','장안청운록'),('zh-CN','长安青云录')]:
  page.select_option('#language-select',lang)
  page.get_by_text(name,exact=True).first.wait_for(timeout=25000)
  if lang=='en':
   assert not re.search('[一-龥]',page.locator('.square-heading').inner_text())
   assert page.locator('#character-search').get_attribute('placeholder')=='Search characters and tags'
  if lang=='en':
   page.get_by_text(name,exact=True).first.click()
   page.locator('#entry-accept').click()
  page.locator('.role-summary h1').get_by_text(name,exact=True).or_(page.locator('.role-summary h1').filter(has_text=name)).first.wait_for()
  text=page.locator('.role-detail').inner_text()
  if lang in ('vi','en','ko'):assert not re.search('[一-龥]',text),re.findall('[一-龥]+',text)[:10]
  if lang=='ja':assert '今回は古代' in text and '性取向' not in text
  print(lang,'OK')
 browser.close()
