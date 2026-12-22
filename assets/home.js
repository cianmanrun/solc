import {usd,readJSON} from './boards.js?v=solcove-x1';
import {V as createChart} from './lightweight-charts.production-B1zPbcNc.js';
import {p as lookup,w as webRTC} from './leaks-ByV4Hvpl.js';
const id=k=>document.getElementById(k);
const host=id('herochart');
const chart=createChart(host,{autoSize:true,layout:{background:{color:'#08140f'},textColor:'#b0c5b9'},grid:{vertLines:{color:'#172d22'},horzLines:{color:'#172d22'}},timeScale:{secondsVisible:false},handleScroll:false,handleScale:false});
const series=chart.addAreaSeries({lineColor:'#99dfb5',topColor:'#70c59266',bottomColor:'#70c59204',lineWidth:2,priceLineVisible:false});
let request=0;
const gecko={SOL:'solana',XMR:'monero',ZEC:'zcash'};
async function load(key){
  const seq=++request;
  const solc=key==='SOLC';
  const meta=id('chart-meta');
  document.querySelectorAll('[data-coin]').forEach(b=>{b.classList.toggle('on',b.dataset.coin===key);b.setAttribute('aria-pressed',b.dataset.coin===key)});
  series.setData([]);
  for(const k of ['f-last','f-chg','f-range'])id(k).textContent='—';
  id('period').textContent=solc?'24h':'90d';
  meta.textContent='Loading '+key+'…';
  try{
    let raw;
    if(solc) {
      const res=await readJSON('https://api.geckoterminal.com/api/v2/networks/solana/pools/3EEzxPgc5z3Ezx1YmqmxYEko96hohke8DXpNQAq9qnTC/ohlcv/minute?aggregate=15&limit=96&currency=usd');
      raw=res.data.attributes.ohlcv_list.map(a=>[a[0],a[4]]);
    } else {
      const res=await readJSON('https://api.coingecko.com/api/v3/coins/'+gecko[key]+'/market_chart?vs_currency=usd&days=90&interval=daily');
      raw=res.prices.map(a=>[Math.floor(a[0]/1000),a[1]]);
    }
    if(seq!==request) return;
    const points=[...new Map(raw)].filter(([t,v])=>t>0&&v>0).sort((a,b)=>a[0]-b[0]).map(([time,value])=>({time,value}));
    if(points.length<2) throw Error('No data');
    const values=points.map(p=>p.value),last=values.at(-1);
    chart.applyOptions({timeScale:{timeVisible:solc}});
    series.applyOptions({priceFormat:{type:'price',precision:solc?8:2,minMove:solc?1e-8:0.01}});
    series.setData(points);
    chart.timeScale().fitContent();
    meta.textContent=solc?'SOLC / USD · 15m · GeckoTerminal':'USD · Daily · CoinGecko';
    id('f-last').textContent=usd(last,key);
    id('period').textContent='Change';
    id('f-chg').textContent=((last/values[0]-1)*100).toFixed(2)+'%';
    id('f-range').textContent=usd(Math.min(...values),key)+' – '+usd(Math.max(...values),key);
  }catch{if(seq===request) meta.textContent=key+' history unavailable. Select again to retry.';}
}
document.querySelectorAll('[data-coin]').forEach(b=>b.onclick=()=>load(b.dataset.coin));
load('SOLC');
let run=0;
const fill=(k,v)=>document.querySelector('[data-x="'+k+'"]').textContent=v||'Unavailable';
id('clear').onclick=()=>{
  run++;
  for(const k of ['ip','org','loc','rtc']) fill(k,'Not checked');
  id('verdict').textContent='Results removed from this page.';
  id('check').disabled=false;
  id('clear').disabled=true;
};
id('check').onclick=async()=>{
  const n=++run;
  id('clear').disabled=false;
  id('check').disabled=true;
  id('verdict').textContent='Checking this connection…';
  const [a,b]=await Promise.all([Promise.race([lookup(),new Promise(r=>setTimeout(()=>r({}),14000))]),webRTC()]).catch(()=>[{},{}]);
  if(n!==run) return;
  fill('ip',a.ip);fill('org',a.org);fill('loc',[a.city,a.country].filter(Boolean).join(', '));
  fill('rtc',b.supported?(b.publicIps.join(', ')||'No public candidate returned'):'Unavailable');
  id('verdict').textContent=a.ip?'Only this tab was checked. See the Network board for limitations.':'The lookup failed or was blocked. Retry or check your connection.';
  id('check').disabled=false;
};
