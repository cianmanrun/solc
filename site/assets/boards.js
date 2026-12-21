// Public project links. Empty values keep the reserved X and CA controls inactive.
const identity = { x: "", mint: "" };
export const marketMint = "9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC";
const s={SOLC:{light:"#9be7bb"},SOL:{light:"#f9f4e6"},XMR:{light:"#aed5bd"},ZEC:{light:"#e9dcb8"}},h=[["terminal.html","Terminal"],["vault.html","Vault"],["exchange.html","Exchange"],["agent.html","Agent"],["network.html","Network"],["privacy.html","Security"],["download.html","Download"]],u={"guide.html":["Getting started","Beginner's guide"],"terminal.html":["Trading (public ledger)","Terminal"],"vault.html":["Treasury design","Vault"],"exchange.html":["Treasury design","Exchange"],"agent.html":["Treasury design","Agent"],"network.html":["Infrastructure","Network"],"privacy.html":["Infrastructure","Security and threat model"],"download.html":["Infrastructure","Download and build"]},d=location.pathname.split("/").pop()||"index",l=d.endsWith(".html")?d:d+".html";function y(){return new Date().toLocaleString("en-US",{month:"long",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"})}var g;(g=document.getElementById("hdr"))==null||g.insertAdjacentHTML("afterbegin",`<div id="header"><div class="in">
    <a class="logo" href="index.html"><img src="logo.png" alt="" width="58" height="58" />SOLCOVE<small>Trading and personal treasury for Solana Classic.</small></a>
    <div class="userbox">
      <div>Welcome, <b>Guest</b>. No login. <a href="app.html">Terminal</a> · <a href="download.html">Source code</a>.</div>
      <div class="time" id="clock">${y()}</div>
    </div>
  </div></div>
  <div id="tabs">
    <a href="index.html" class="${l==="index.html"?"active":""}">Home</a>
    <a href="guide.html" class="${l==="guide.html"?"active":""}">Guide</a>
    ${h.map(([e,t])=>`<a href="${e}" class="${e===l?"active":""}">${t}</a>`).join("")}
    <span class="right">
      <a class="social" aria-disabled="true" target="_blank" rel="noopener noreferrer" title="SOLCOVE on X · TBA" aria-label="SOLCOVE on X · TBA"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg></a>
      <a class="open" href="app.html">Open terminal »</a>
    </span>
  </div>
  <div id="news"><b>Markets · 24h:</b><span class="items" id="news-items">
    ${Object.keys(s).map(e=>`<span class="px"><b style="color:${s[e].light}">${e}</b> <span data-px="${e}">…</span> <span data-chg="${e}"></span></span>`).join("")}  </span></div>
  <div class="nav"><a href="index.html">SOLCOVE</a>${u[l]?u[l].map(e=>`<span class="sep">»</span>${e}`).join(""):'<span class="sep">»</span>Index'}</div>`);setInterval(()=>{const e=document.getElementById("clock");e&&(e.textContent=y())},1e3);var f;(f=document.getElementById("ftr"))==null||f.insertAdjacentHTML("afterbegin",`<div id="footer">
    <span class="cols">
      <a href="guide.html">Beginner's guide</a><a href="terminal.html">Terminal</a><a href="vault.html">Vault</a><a href="exchange.html">Exchange</a><a href="agent.html">Agent</a><a href="network.html">Network</a><a href="privacy.html">Security</a><a href="download.html">Download</a>
    </span>
    <span>Independent of Solana Classic. Keys 1–7 switch boards, 0 returns home.</span>
  </div>`);
const social = document.querySelector('#tabs .social');
if (identity.x) {
  social.href = identity.x;
  social.removeAttribute('aria-disabled');
  social.title = 'SOLCOVE on X';
  social.setAttribute('aria-label',social.title);
  const badge = document.querySelector('[data-x-status]');
  if(badge) badge.replaceChildren(Object.assign(document.createElement('a'),{href:identity.x,textContent:'X · SOLCOVE'}));
}
const ca = document.querySelector('#ca');
if (ca && identity.mint) {
  const copy = document.querySelector('[data-copy]');
  ca.textContent = identity.mint;
  document.querySelector('[data-status]').textContent = 'Verify this full SOLCOVE mint before trading. SOLC is a separate asset.';
  copy.disabled = false;
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(identity.mint); copy.textContent='Copied'; }
    catch { getSelection().selectAllChildren(ca); copy.textContent='Select & copy'; }
    setTimeout(()=>copy.textContent='Copy CA',1800);
  };
}
addEventListener('keydown', e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest('textarea,input,select,[contenteditable]')) return;
  if(e.key==='0') location.href='index.html';
  if(h[+e.key-1]) location.href=h[+e.key-1][0];
});
export async function readJSON(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(12000)});
  if(!r.ok) throw Error('Provider unavailable');
  return r.json();
}
export const usd=(n,key)=>'$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:key==='SOLC'?8:2});
function paint(key,price,delta){
  const ok=Number(price)>0;
  document.querySelectorAll('[data-px="'+key+'"]').forEach(el=>el.textContent=ok?usd(price,key):'Unavailable');
  document.querySelectorAll('[data-chg="'+key+'"]').forEach(el=>{
    el.textContent=ok && Number.isFinite(delta)?(delta>=0?'▲ ':'▼ ')+Math.abs(delta).toFixed(2)+'%':'';
    el.className=delta>=0?'up':'dn';
  });
}
async function update(){
  if(document.hidden) return;
  readJSON('https://lite-api.jup.ag/tokens/v2/search?query='+marketMint).then(items=>{
    const p=items.find(t=>t.id===marketMint);
    paint('SOLC',p?.usdPrice,p?.stats24h?.priceChange);
  }).catch(()=>paint('SOLC'));
  const ids={SOL:'solana',XMR:'monero',ZEC:'zcash'};
  try{
    const quotes=await readJSON('https://api.coingecko.com/api/v3/simple/price?ids=monero,zcash,solana&vs_currencies=usd&include_24hr_change=true');
    for(const [key,id] of Object.entries(ids)) paint(key,quotes[id]?.usd,quotes[id]?.usd_24h_change);
  } catch { for(const key of Object.keys(ids)) paint(key); }
}
update();
setInterval(update,90000);
document.addEventListener('visibilitychange',update);
