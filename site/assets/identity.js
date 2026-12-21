// The publisher writes one file on a separate branch. The site only performs public reads.
export const feed='https://api.github.com/repos/cianmanrun/solc/contents/identity.json?ref=solcove-live';
export const signalURL='https://ntfy.sh/solcove-revision-97ab420fb2db4e949bd96e37';
const backup='https://raw.githubusercontent.com/cianmanrun/solc/solcove-live/identity.json';
export async function readIdentity(url=feed){
  const primary=url===feed;
  const res=await fetch(primary?url+'&t='+Date.now():url,{
    headers:primary?{Accept:'application/vnd.github.raw+json'}:{},
    cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(7000)
  });
  if(!res.ok)throw Error('Address feed unavailable');
  const data=await res.json();
  if(!validFeed(data))throw Error('Invalid address feed');
  return data;
}
export const marketMint='9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC';
export function validMint(value){
  if(typeof value!=='string'||value===marketMint||value==='1'.repeat(32)||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value))return false;
  const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n=0n;
  for(const c of value)n=n*58n+BigInt(alphabet.indexOf(c));
  return value.match(/^1*/)[0].length+Math.ceil(n.toString(16).length/2)===32;
}
export function validFeed(data){
  return data?.schema===1&&Number.isSafeInteger(data.revision)&&data.revision>0&&(data.mint===''||validMint(data.mint));
}
export function watchIdentity(){
  const ca=document.getElementById('ca');
  if(!ca)return;
  const copy=document.querySelector('[data-copy]');
  const status=document.querySelector('[data-status]');
  const empty=status.textContent;
  let revision=0, mint='', timer, feedback, failures=0, pending=false;
  const versionKey='solcove:seen-address-revision';
  function render(data){
    let seen=0;
    try{seen=Number(localStorage.getItem(versionKey));}catch{}
    if(Number.isSafeInteger(seen)&&data.revision<seen)throw Error('Stale GitHub read');
    if(data.revision>seen)try{localStorage.setItem(versionKey,String(data.revision));}catch{}
    if(data.revision<revision)return;
    if(data.revision===revision&&mint!==data.mint)throw Error('Conflicting update');
    if(data.revision===revision&&!failures)return;
    revision=data.revision;
    ca.dataset.revision=String(revision);
    mint=data.mint;
    clearTimeout(feedback);
    ca.textContent=mint||'TBA';
    copy.disabled=!mint;
    copy.textContent='Copy CA';
    status.textContent=mint?'Check the full SOLCOVE mint before trading. SOLC is a separate asset.':empty;
  }
  copy.onclick=async()=>{
    const current=mint;
    if(!current)return;
    try{
      await navigator.clipboard.writeText(current);
      if(current===mint)copy.textContent='Copied';
    }catch{
      if(current!==mint)return;
      const selection=window.getSelection();
      selection.removeAllRanges();selection.selectAllChildren(ca);
      copy.textContent='Select & copy';
    }
    clearTimeout(feedback);
    feedback=setTimeout(()=>{copy.textContent='Copy CA'},1600);
  };
  // The public event stream can only request a fresh GitHub read. It never supplies an address.
  let stream, queuedSignal, requested=false, lastSignal=-Infinity, retry, backoff=2000;
  async function poll(){
    clearTimeout(timer);
    if(document.hidden)return;
    if(pending){requested=true;return;}
    pending=true;
    try{
      let data;
      try{ data=await readIdentity(); }
      catch{ data=await readIdentity(backup); }
      if(data.revision<revision)throw Error('Outdated address');
      render(data);
      failures=0;
    }catch{
      if(++failures>=3){
        copy.disabled=true;
        status.textContent='Address feed unavailable. Retrying automatically. Confirm the current address before use.';
      }
    }finally{
      pending=false;
      // Keep ordinary GitHub reads below its public hourly limit.
      const delay=requested?300:failures?Math.min(90000,5000*2**Math.min(5,failures)):120000;
      requested=false;
      if(!document.hidden)timer=setTimeout(poll,delay);
    }
  }
  function listen(){
    if(document.hidden||stream||!window.EventSource)return;
    const source=stream=new EventSource(signalURL+'/sse');
    source.onmessage=e=>{
      try{
        const hint=JSON.parse(e.data);
        if(hint.event!=='message'||!/^v[1-9][0-9]{0,14}$/.test(hint.message)||Number(hint.message.slice(1))<=revision)return;
        if(queuedSignal)return;
        queuedSignal=setTimeout(()=>{
          queuedSignal=undefined;
          if(Number(hint.message.slice(1))<=revision)return;
          lastSignal=performance.now();
          poll();
        },Math.max(0,3000-(performance.now()-lastSignal)));
      }catch{}
    };
    source.onopen=()=>{
      if(backoff>2000)poll();
      backoff=2000;
    };
    source.onerror=()=>{
      source.close();
      if(stream!==source)return;
      stream=undefined;
      retry=setTimeout(listen,backoff);
      backoff=Math.min(backoff*2,120000);
    };
  }
  function stop(){
    clearTimeout(timer);clearTimeout(retry);clearTimeout(queuedSignal);queuedSignal=undefined;
    stream?.close();stream=undefined;
  }
  function resume(){
    if(document.hidden){stop();return;}
    listen();poll();
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('online',resume);
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',event=>{if(event.persisted)resume()});
  resume();
}
