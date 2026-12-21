"""Run with Python Playwright and Chrome. Wallet fixture refuses all signatures."""
import os,subprocess,time,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.request import Request,urlopen
from urllib.error import HTTPError
root=Path(__file__).resolve().parent.parent
port='49761'
base='http://127.0.0.1:'+port+'/'
server=subprocess.Popen(['node','scripts/server.mjs'],cwd=root,env={'PATH':os.environ['PATH'],'SystemRoot':os.environ.get('SystemRoot',''),'SOLCOVE_PORT':port})
try:
 time.sleep(1)
 for origin,expected in [('https://example.org',403),(base[:-1],400)]:
  try:urlopen(Request(base+'api/wallet',data=b'{"coin":"XMR","account":0}',headers={'origin':origin,'content-type':'application/json','x-solcove':'local'}));raise AssertionError('wallet endpoint accepted unexpected call')
  except HTTPError as e:assert e.code==expected,(e.code,expected)
 print('PASS server origin and unconfigured credential checks')
 with sync_playwright() as w:
  b=w.chromium.launch(channel='chrome')
  for wallet in ['phantom','solflare','backpack','coinbaseSolana']:
   p=b.new_page(viewport={'width':1440,'height':1000})
   p.set_default_timeout(9000)
   errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.add_init_script('''(()=>{
     const type='''+json.dumps(wallet)+''';
     const key="9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC";
     window.signs=0;
     const callbacks={};
     const test={publicKey:key,connect:async()=>({publicKey:key}),on:(k,f)=>callbacks[k]=f,
       removeListener:(k)=>delete callbacks[k],disconnect:async()=>{},signTransaction:async()=>{window.signs++;throw Error("Test rejection")}};
     test.isSolflare=type==="solflare";test.isBackpack=type==="backpack";test.isCoinbaseWallet=type==="coinbaseSolana";
     window[type]=type==="phantom"||type==="backpack"?{solana:test}:test;
     window.changeWallet=()=>callbacks.accountChanged?.("11111111111111111111111111111111");
   })()''')
   def mock(route):
    data=route.request.post_data_json
    method=data['method']
    if method=='sendTransaction':errors.append('unexpected broadcast');return route.abort()
    result={'getGenesisHash':'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','getBalance':{'context':{'slot':1},'value':1000000000},'getSlot':123,
    'getLatestBlockhash':{'value':{'blockhash':'11111111111111111111111111111111','lastValidBlockHeight':150}},
    'getTokenAccountsByOwner':{'context':{'slot':1},'value':[]},'getAccountInfo':{'value':None},'getFeeForMessage':{'value':5000},'simulateTransaction':{'value':{'err':None}}}.get(method)
    route.fulfill(json={'id':data['id'],'jsonrpc':'2.0','result':result})
   p.route('https://solana-rpc.publicnode.com/**',mock)
   p.goto(base+'app.html',wait_until='domcontentloaded')
   p.get_by_text('connect wallet',exact=True).first.click()
   p.get_by_text('disconnect',exact=True).first.wait_for()
   p.locator('nav button').nth(1).click()
   p.get_by_placeholder('Solana address',exact=True).fill('GvBHN5HGvGCircwrMAAinJddHp3JhmVo15G16pxBpump')
   p.get_by_label('Amount',exact=True).fill('0.01')
   p.get_by_text('Simulate transfer',exact=True).click()
   try:p.get_by_text('Sign in wallet & send').click()
   except Exception:print(p.locator('.main').inner_text());raise
   p.get_by_text('Test rejection').wait_for()
   assert p.evaluate('signs')==1
   p.locator('nav button').first.click()
   p.get_by_text('disconnect',exact=True).first.wait_for()
   p.evaluate('changeWallet()')
   p.get_by_text('connect wallet',exact=True).first.wait_for()
   assert not errors,errors
   print('PASS',wallet,'connect, switch views, simulate, reject, account change')
   p.close()
  for width,view,target in [(1440,'terminal','img'),(390,'vault','a.brand')]:
   p=b.new_page(viewport={'width':width,'height':840},has_touch=width<760)
   p.goto(base+'app.html?view='+view,wait_until='domcontentloaded')
   brand=p.get_by_role('link',name='SOLCOVE home')
   assert brand.get_attribute('href')=='./'
   if width<760:brand.tap()
   else:brand.locator(target).click()
   p.wait_for_url(base,wait_until='domcontentloaded',timeout=9000)
   p.locator('table.boards').wait_for(timeout=9000)
   print('PASS home navigation',width,view)
   p.close()
  b.close()
finally:
 server.terminate();server.wait()
