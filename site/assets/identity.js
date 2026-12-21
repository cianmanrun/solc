// The publisher writes one file on a separate branch. The site only performs public reads.
export const feed='https://raw.githubusercontent.com/cianmanrun/solc/solcove-live/identity.json';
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
  function render(data){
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
  async function poll(){
    clearTimeout(timer);
    if(document.hidden||pending)return;
    pending=true;
    const start=performance.now();
    try{
      const res=await fetch(feed+'?t='+Math.floor(Date.now()/1000),{
        cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(6000)
      });
      if(!res.ok)throw Error('Feed unavailable');
      const data=await res.json();
      if(!validFeed(data)||data.revision<revision)throw Error('Invalid or outdated address');
      render(data);
      failures=0;
    }catch{
      if(++failures>=3){
        copy.disabled=true;
        status.textContent='Address feed unavailable. Retrying automatically. Confirm the current address before use.';
      }
    }finally{
      pending=false;
      if(!document.hidden)timer=setTimeout(poll,Math.max(200,Math.min(30000,1500*2**Math.min(failures,5))-(performance.now()-start)));
    }
  }
  document.addEventListener('visibilitychange',poll);
  window.addEventListener('online',poll);
  window.addEventListener('pageshow',poll);
  poll();
}
