"""Local, isolated clock, home navigation and live address UI tests. No remote writes."""
import os,subprocess,time,datetime
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parent.parent
port='49763'
base='http://127.0.0.1:'+port+'/'
server=subprocess.Popen(['node','scripts/server.mjs'],cwd=root,env=dict(os.environ,SOLCOVE_PORT=port))
try:
 time.sleep(0.6)
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chrome')
  for width,zone in [(1440,'America/Los_Angeles'),(390,'Asia/Shanghai')]:
   ctx=b.new_context(viewport={'width':width,'height':880},timezone_id=zone,permissions=['clipboard-read','clipboard-write'])
   p=ctx.new_page()
   feed=dict(schema=1,revision=1,mint='')
   p.route('https://api.github.com/repos/cianmanrun/solc/contents/identity.json*',lambda r:r.fulfill(json=feed,headers={'Access-Control-Allow-Origin':'*'}))
   p.add_init_script("""window.EventSource=class{constructor(){window.feedEvents=this}close(){}};
    window.hint=n=>window.feedEvents.onmessage({data:JSON.stringify({event:'message',message:'v'+n})});""")
   p.goto(base,wait_until='domcontentloaded')
   ca=p.locator('#ca')
   copy=p.locator('[data-copy]')
   expect(ca).to_have_attribute('data-revision','1')
   expect(copy).to_be_disabled()
   dt=datetime.datetime.strptime(p.locator('#clock').inner_text(),'%B %d, %Y at %H:%M:%S UTC').replace(tzinfo=datetime.timezone.utc)
   assert abs(dt.timestamp()-time.time())<3
   feed.update(revision=2,mint='So11111111111111111111111111111111111111112')
   p.evaluate('hint(2)')
   expect(ca).to_have_text(feed['mint'])
   expect(ca).to_be_visible()
   copy.click()
   assert p.evaluate('navigator.clipboard.readText()')==feed['mint']
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   feed.update(revision=1,mint='')
   p.evaluate("window.dispatchEvent(new Event('online'))")
   p.wait_for_timeout(350)
   expect(ca).to_have_text('So11111111111111111111111111111111111111112')
   feed.update(revision=3,mint='')
   p.evaluate('hint(3)')
   expect(ca).to_have_text('TBA')
   expect(copy).to_be_disabled()
   feed.update(revision=4,mint='So11111111111111111111111111111111111111112')
   p.evaluate("window.dispatchEvent(new Event('online'))")
   expect(ca).to_have_attribute('data-revision','4')
   expect(copy).to_be_enabled()
   p.reload(wait_until='domcontentloaded')
   expect(ca).to_have_text(feed['mint'])
   print('PASS',width,zone,'UTC and TBA / mint / copy / clear without refresh')
   ctx.close()
  b.close()
finally:
 server.terminate();server.wait()
