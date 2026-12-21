import {SOLC,CLASSIC,allocation,check,draft,fmt,node,owner,sale,signature,snapshot,units} from './ledger.mjs';
import * as rt from './runtime.mjs';
import {Notebook} from './notebook.jsx';
export * from './runtime.mjs';
export {same,signatureOf} from './ledger.mjs';
let React,useStore,Versioned;
export function attach(lib,hook,tx){React=lib;useStore=hook;Versioned=tx;rt.watch();}
const stamp=ms=>new Date(ms).toLocaleString();
const fail=e=>e?.message||String(e);
const short=s=>s.slice(0,6)+'…'+s.slice(-6);
function useRefresh(...events){
 const [,render]=React.useReducer(x=>x+1,0);
 React.useEffect(()=>{
  events.forEach(e=>window.addEventListener(e,render));
  return ()=>events.forEach(e=>window.removeEventListener(e,render));
 },[]);
}
function useJob(){
 const [state,set]=React.useState({});const lock=React.useRef(false);
 async function run(fn){
  if(lock.current)return;
  lock.current=true;set({busy:true});
  try{const message=await fn();set({message});}catch(e){set({error:fail(e)});}finally{lock.current=false;}
 }
 return [run,state.busy,<div aria-live="polite" className={state.error?'err':'ok'}>{state.busy?'Working…':state.error||state.message}</div>];
}
function Panel({title,tag,children}){
 return <section className="panel"><div className="ph"><span>{title}</span><span className="r dim">{tag}</span></div><div className="pb">{children}</div></section>;
}
function Link({href,children}){return <a target="_blank" rel="noreferrer" href={href}>{children} ↗</a>}
function Receipt({item}){
 const [run,busy,status]=useJob();
 return <div className="cw-line"><div><b>{item.kind}</b> · {stamp(item.ts)} <strong className={['failed','unknown'].includes(item.status)?'warn':'or'}>{item.status}</strong></div>
 <div>{item.description}</div>
 {item.sig&&<div className="cw-bar"><code>{item.sig}</code>{!item.classic&&<Link href={'https://solscan.io/tx/'+item.sig}>Solscan</Link>}<button disabled={busy} onClick={()=>run(async()=>{await rt.refresh(item);})}>Recheck</button></div>}
 {item.slot&&<div className="dim">Slot {item.slot}{item.detail?' · '+item.detail:''}</div>}{status}</div>;
}
function Transfer({account,proposal}){
 const [run,busy,status]=useJob();
 const [form,set]=React.useState({to:'',asset:'SOL',amount:proposal?.amount||''});
 const [review,setReview]=React.useState(null);
 const [result,done]=React.useState(null);
 const change=k=>e=>{set({...form,[k]:e.target.value});setReview(null);};
 const preview=()=>run(async()=>{
  if(proposal){
   const current=await snapshot(rt.rpc(),account);
   check(current.raw>=units(form.amount)+units(proposal.reserve),'The reserve would be breached.');
   check(!rt.history().some(r=>r.proposal===proposal.sig&&r.status!=='failed'),'A transfer already refers to this sale.');
  }
  const p=await draft(rt.rpc(),account,form.to,form.asset,form.amount);
  if(proposal)check((await snapshot(rt.rpc(),account)).raw>=units(p.amount)+units(p.fee)+units(proposal.reserve),'Keep more SOL for the reserve and fee.');
  setReview({...p,proposal:proposal?.sig});
 });
 if(!account)return <div>Connect your Solana wallet in Terminal to prepare a transfer. A watched address cannot sign.</div>;
 if(result)return <><Receipt item={rt.history().find(i=>i.sig===result)||{kind:'Transfer',sig:result,status:'submitted',ts:Date.now()}}/><button onClick={()=>useAnother()}>New transfer</button></>;
 function useAnother(){done(null);set({asset:'SOL',amount:'',to:''});}
 return <>
 <div className="dim">From {account} · Solana mainnet only</div>
 <label>Recipient wallet<input value={form.to} onChange={change('to')} placeholder="Solana address"/></label>
 <div className="cw-bar"><label>Amount<input value={form.amount} onChange={change('amount')} inputMode="decimal" disabled={!!proposal}/></label>
 <select aria-label="Transfer asset" disabled={!!proposal} value={form.asset} onChange={change('asset')}><option>SOL</option><option>SOLC</option></select>
 <button disabled={busy||!form.to||!form.amount} onClick={preview}>Simulate transfer</button></div>
 {review&&<div className="cw-line"><b>Review · {review.amount} {review.asset}</b><p>To {review.to}</p>
 <p>Network fee {review.fee} SOL · Account rent {review.rent} SOL</p>
 <p>Simulation passed. Review expires in 45 seconds. Your wallet will ask for approval.</p>
 <div className="cw-bar"><button disabled={busy} onClick={()=>run(async()=>{const p=review;setReview(null);done(await rt.submit(p,Versioned));})}>Sign in wallet &amp; send</button>
 <button disabled={busy} onClick={()=>setReview(null)}>Cancel</button></div></div>}
 {status}</>;
}
function WalletRead(){
 const {setTreasury}=useStore();
 function include(data){
  if(data.coin==='XMR')setTreasury({xmrOpen:true,xmr:Number(data.values[0][1])});
  else setTreasury({zecReachable:true,zec:data.values.reduce((n,[k,v])=>n+Number(v),0),zecTransparent:Number(data.values.find(([k])=>k==='transparent')?.[1]||0)});
 }
 const [run,busy,status]=useJob();
 const [data,set]=React.useState(null);
 const [coin,select]=React.useState('XMR');
 const [account,num]=React.useState('0');
 return <Panel title="Private wallet reader" tag={rt.local?'Loopback':'Local companion'}>
 <p>Read an open Monero wallet or a Zcash account on your machine. RPC credentials stay in the local service. No private keys are requested.</p>
 {rt.local?<><div className="cw-bar"><select value={coin} onChange={e=>{select(e.target.value);set(null);}}><option>XMR</option><option>ZEC</option></select><label>Account index<input type="number" min="0" value={account} onChange={e=>{num(e.target.value);set(null)}}/></label>
 <button disabled={busy} onClick={()=>run(async()=>{set(null);set(await rt.bridge('wallet',{coin,account:Number(account)}));})}>Read wallet</button></div>
 {data&&<><b>{data.coin} · Account {data.account} · height {data.height}</b>{data.values.map(([k,v])=><div key={k}>{k} · {v}</div>)}
 <button onClick={()=>{include(data);run(async()=>'Snapshot included until this tab reloads or you remove it.')}}>Include balance in this tab</button>
 {data.addresses.map(x=><code key={x}>{x}</code>)}{data.rows.map((r,i)=><div key={i} className="cw-line">{r}</div>)}</>}<button onClick={()=>{set(null);setTreasury({xmrOpen:false,zecReachable:false,xmr:0,zec:0,zecTransparent:0});run(async()=>'Local balance snapshots removed.')}}>Remove private balances</button>
 {status}</>:<a href="download.html#companion">Set up local wallet access</a>}
 </Panel>;
}
function Vault({account}){
 const [who,edit]=React.useState(account||'');
 const [results,set]=React.useState({});
 const [run,busy,status]=useJob();
 const read=()=>run(async()=>{
   const key=owner(who);set({});
   await Promise.all([false,true].map(async classic=>{
    try{const x=await snapshot(classic?CLASSIC:rt.rpc(),key,classic);set(old=>({...old,[classic]:x}));}
    catch(e){set(old=>({...old,[classic]:{error:fail(e)}}));}
   }));
 });
 return <><div className="cw-grid"><Panel title="Check one wallet on both networks" tag="Finalized">
 <label>Wallet address<input placeholder="Paste a public address or connect in Terminal" value={who} disabled={busy} onChange={e=>{edit(e.target.value);set({})}}/></label>
 <div className="cw-bar"><button disabled={busy||!who} onClick={read}>Read balances</button>{account&&<button disabled={busy} onClick={()=>{edit(account);set({})}}>Use connected account</button>}</div>
 {status}
 {[false,true].map(c=>{
 const r=results[c];return <div key={String(c)} className="cw-line"><b>{c?'Solana Classic':'Solana'} · {r?.slot?'slot '+r.slot:r?.error?'unavailable':busy?'checking':'awaiting request'}</b>
 {r?.error&&<div className="warn">{r.error}</div>}{r?.slot&&<><div>{fmt(r.raw)} {c?'native SOLC':'SOL'}</div>{r.tokens.map(t=><div key={t.mint}>{fmt(t.raw,t.decimals)} {t.mint===SOLC?'SOLC':'USDC'} · <Link href={'https://solscan.io/account/'+t.ata}>associated account</Link></div>)}</>}</div>;
 })}
 <p className="dim">Checks each genesis hash first. Solana token amounts cover the associated accounts only. Both node operators receive the address.</p>
 </Panel><Panel title="Send from your wallet" tag="SOL / SOLC"><Transfer key={account} account={account}/></Panel></div>
 <div className="cw-grid"><Notebook lib={React} Panel={Panel}/><WalletRead/></div></>;
}
function Bridge(){
 const [amount,set]=React.useState('');
 const [reverse,flip]=React.useState(false);
 const [run,busy,status]=useJob();
 const [checkResult,show]=React.useState(null);
 let result;
 try{const n=units(amount,reverse?9:6);if(n>0n)result=reverse?(n%1000n?'Enter a multiple of 0.000001 SOLC.':fmt(n/1000n,6)+' SOLC · '+(n/1000n)+' units'):fmt(n*1000n)+' native SOLC · '+n*1000n+' units';}catch{}
 return <Panel title="Classic bridge" tag="1:1 before fees">
 <div className="cw-bar"><select aria-label="Direction" value={String(reverse)} onChange={e=>flip(e.target.value==='true')}><option value="false">Solana → Classic</option><option value="true">Classic → Solana</option></select>
 <label>SOLC<input inputMode="decimal" value={amount} onChange={e=>set(e.target.value)}/></label></div>
 <p>{result||'Enter a positive amount to compare units.'}</p>
 <button disabled={busy} onClick={()=>run(async()=>{show(null);const classic=node(CLASSIC,true);const sol=node(rt.rpc());await Promise.all([sol.verify(),classic.verify()]);const slots=await Promise.all([sol.call('getSlot',{commitment:'finalized'}),classic.call('getSlot',{commitment:'finalized'})]);show(slots)})}>Check both networks</button>
 {status}{checkResult&&<div>Verified genesis · Solana slot {checkResult[0]} · Classic slot {checkResult[1]}. Confirm relay availability separately.</div>}
 <p className="warn">Single operator, unaudited bridge. Previewing units does not lock funds. The bridge handles the deposit, release and fees.</p>
 <Link href="https://solanaclassic.io/bridge">Continue on the official bridge</Link></Panel>;
}
function Exchange(){
 const [coin,set]=React.useState(rt.destination);
 const [amount,edit]=React.useState('');
 const [q,quote]=React.useState(null);
 const [run,busy,status]=useJob();
 const [id,order]=React.useState('');
 const [response,result]=React.useState(null);
 const [address,to]=React.useState('');
 const [refund,back]=React.useState('');
 const [accept,agree]=React.useState(false);
 const [now,tick]=React.useState(Date.now());
 React.useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return ()=>clearInterval(t);},[]);
 const fresh=q&&now-q.at<60000;
 const reset=()=>{quote(null);agree(false);};
 return <><div className="cw-grid"><Panel title="Exchange SOL" tag="ChangeNOW · floating">
 <p>Starting with SOLC? Sell for SOL in Terminal first. The provider receives the input amount and pair when you request an estimate.</p>
 <div className="cw-bar"><label>Spend SOL<input inputMode="decimal" value={amount} disabled={busy} onChange={e=>{edit(e.target.value);reset()}}/></label>
 <select aria-label="Receive" value={coin} disabled={busy} onChange={e=>{set(e.target.value);to('');reset()}}><option>XMR</option><option>ZEC</option></select>
 <button disabled={busy||!amount} onClick={()=>run(async()=>{reset();check(units(amount)>0n,'Enter a positive amount.');quote(await rt.reference(fmt(units(amount)),coin));})}>Get estimate</button></div>
 {q&&<div className="cw-line"><strong>{q.amount} SOL → ≈ {q.out} {coin}</strong>
 <p>Minimum {q.min} SOL · {q.forecast?q.forecast+' min · ':''}{fresh?'Updated '+stamp(q.at):'Expired · refresh before continuing'}</p>
 {q.warning&&<p>{q.warning}</p>}{fresh&&<><Link href={'https://changenow.io/exchange?from=sol&to='+coin.toLowerCase()+'&amount='+q.amount}>Review on ChangeNOW</Link>
 <button onClick={()=>{rt.log('Estimate',q.amount+' SOL → ≈ '+q.out+' '+coin,{status:'quote only'});agree(false);run(async()=>'Saved in Activity.')}}>Save estimate in Activity</button></>}</div>}
 {status}<p className="dim">Provider rates and eligibility can change. Check the destination type and refund terms before proceeding. A ZEC quote does not establish shielded delivery.</p>
 </Panel><Bridge/></div>
 <Panel title="Provider orders" tag={rt.local?'Local API':'External service'}>
 {rt.local?<>{fresh&&<><label>{coin} payout address<input value={address} onChange={e=>{to(e.target.value);agree(false)}}/></label>
 <label>Solana refund wallet<input value={refund} onChange={e=>{back(e.target.value);agree(false)}}/></label>
 <label><input type="checkbox" checked={accept} onChange={e=>agree(e.target.checked)}/> Share these addresses with ChangeNOW and request a floating-rate order. No deposit is sent.</label>
 <button disabled={!accept||busy||!address||!refund} onClick={()=>run(async()=>{agree(false);const o=await rt.bridge('order',{coin,amount:q.amount,address,refund:owner(refund)});result(o);order(o.id);reset();rt.log('Provider',o.id+' · SOL → '+coin,{status:o.status||'created'})})}>Create deposit order</button></>}
 <div className="cw-bar"><input aria-label="Order ID" value={id} onChange={e=>{order(e.target.value);result(null)}} placeholder="ChangeNOW order ID"/><button disabled={busy||!id} onClick={()=>run(async()=>result(await rt.bridge('status',{id})))}>Check order</button></div>
 {response&&Object.entries(response).map(([k,v])=><div key={k}>{k} · {String(v)}</div>)}<p>Compare the order and deposit details on the provider site before sending anything.</p></>:<><label>Existing ChangeNOW order ID<input value={id} onChange={e=>order(e.target.value.trim())} placeholder="Look up an existing order"/></label><p>Finish the order with the provider. <a href="download.html#companion">Use your own provider API key in the local companion</a> to create and check orders here. No shared key is embedded on this public site.</p></>}
 {id&&<Link href={'https://changenow.io/exchange/txs/'+encodeURIComponent(id)}>Open order</Link>}
 </Panel></>;
}
function Agent({account}){
 const [rules,put]=React.useState(rt.load('cove.rules',[]));
 const [side,setSide]=React.useState('above');
 const [price,limit]=React.useState('');
 const [market,setMarket]=React.useState(null);
 const [run,busy,status]=useJob();
 const initial=rt.load('cove.policy',{share:'25',reserve:'0.02'});
 const [policy,change]=React.useState(initial);
 const [sig,set]=React.useState('');
 const [cost,basis]=React.useState('');
 const [offer,show]=React.useState(null);
 const [approval,approve]=React.useState(false);
 React.useEffect(()=>{
  const refresh=()=>put(rt.load('cove.rules',[]));
  const update=e=>setMarket(e.detail);
  addEventListener('cove-data',refresh);addEventListener('storage',refresh);addEventListener('cove-price',update);
  dispatchEvent(new Event('cove-check'));
  return ()=>{removeEventListener('storage',refresh);removeEventListener('cove-data',refresh);removeEventListener('cove-price',update)};
 },[]);
 function update(items){rt.save('cove.rules',items);dispatchEvent(new Event('cove-check'));}
 function reset(){show(null);approve(false);}
 const calculate=()=>run(async()=>{
  reset();
  const [verified,totals]=await Promise.all([sale(rt.rpc(),sig.trim(),account),snapshot(rt.rpc(),account)]);
  const res=allocation(verified.delta,units(cost),totals.raw,units(policy.reserve),units(policy.share,2));
  const r={sig:sig.trim(),sold:fmt(verified.sold,6),delta:fmt(verified.delta),amount:fmt(res.amount),reserve:policy.reserve,net:fmt(res.net),available:fmt(res.available),share:fmt(res.share),slot:verified.slot};
  show(r);
 });
 return <div className="cw-grid">
 <Panel title="SOLC price alerts" tag="Jupiter · USD">
 <p>One alert per target. An armed rule fires on the first matching reading. Checks every 30 seconds while this terminal is visible. No automatic orders.</p>
 <div className="cw-bar"><select value={side} onChange={e=>setSide(e.target.value)}><option>above</option><option>below</option></select>
 <input aria-label="Target USD" placeholder="USD per SOLC" value={price} inputMode="decimal" onChange={e=>limit(e.target.value)}/>
 <button disabled={!Number.isFinite(+price)||+price<=0} onClick={()=>{update([...rules,{id:crypto.randomUUID(),price:+price,side,enabled:true}]);limit('')}}>Arm alert</button></div>
 <div className="dim">{market?.error|| (market?'$'+market.price+' · '+stamp(market.ts):'Add a target to begin monitoring.')}</div>
 {rules.map(r=><div className="cw-line" key={r.id}><b>SOLC {r.side} &#36;{r.price}</b> · {r.enabled?'Armed':r.triggered?'Triggered '+stamp(r.triggered):'Paused'}
 <div className="cw-bar"><button onClick={()=>update(rules.map(x=>x.id===r.id?{...x,enabled:!x.enabled,triggered:null}:x))}>{r.enabled?'Pause':'Rearm'}</button>
 <button onClick={()=>update(rules.filter(x=>x.id!==r.id))}>Remove</button></div></div>)}
 </Panel>
 <Panel title="Reserve rule" tag="Verified SOLC sales">
 <p>Use the net SOL increase from a finalized Jupiter sale. Enter the cost of the units sold, including acquisition costs. The observed change can include rent and other movements in the same transaction.</p>
 <div className="cw-bar">{['share','reserve'].map(k=><label key={k}>{k==='share'?'Gain to set aside (%)':'Keep in wallet (SOL)'}<input value={policy[k]} onChange={e=>{change({...policy,[k]:e.target.value});reset()}}/></label>)}
 <button onClick={()=>run(async()=>{check(units(policy.share,2)<=10000n,'Share cannot exceed 100%.');units(policy.reserve);rt.save('cove.policy',policy);return 'Rule saved in this browser.';})}>Save rule</button></div>
 {!account?<p>Connect a wallet in Terminal to verify a sale and prepare a proposal.</p>:<>
 <label>Finalized sale signature<input list="sales" value={sig} onChange={e=>{set(e.target.value);reset()}}/></label>
 <datalist id="sales">{rt.load('bb.trades.browser',[]).filter(x=>x.wallet===account&&x.in_mint===SOLC&&x.signature).map(t=><option key={t.id} value={t.signature}/>)}</datalist>
 <label>Cost basis in SOL<input value={cost} inputMode="decimal" onChange={e=>{basis(e.target.value);reset()}}/></label>
 <button disabled={busy||!sig||!cost} onClick={calculate}>Verify &amp; calculate</button></>}
 {status}
 {offer&&<div className="cw-line">
 <Link href={'https://solscan.io/tx/'+offer.sig}>Slot {offer.slot}</Link>
 <p>Sold {offer.sold} SOLC · net wallet change +{offer.delta} SOL</p>
 <p>Gain {offer.net} SOL · share {offer.share} SOL · above reserve {offer.available} SOL</p>
 <strong>Proposal {offer.amount} SOL before transfer fee</strong>
 <div className="cw-bar"><button disabled={approval||offer.amount==='0'} onClick={()=>approve(true)}>Review destination</button><button onClick={reset}>Dismiss</button></div>
 {approval&&<Transfer account={account} proposal={offer}/>}</div>}
 </Panel></div>;
}
function Activity(){
 const [run,busy,status]=useJob();
 const [sig,set]=React.useState('');
 const [chain,pick]=React.useState('Solana');
 const [filter,find]=React.useState('');
 const [rows,more]=React.useState(15);
 const records=rt.history();
 const visible=records.filter(e=>JSON.stringify(e).toLowerCase().includes(filter.toLowerCase()));
 return <div className="cw-grid"><Panel title="Transaction inspector" tag="Read only">
 <p>Query a signature on the network where it was submitted. Unknown means no record was returned. Do not submit a second payment until you know the outcome.</p>
 <label>Signature<input value={sig} onChange={e=>set(e.target.value.trim())}/></label>
 <div className="cw-bar"><select value={chain} onChange={e=>pick(e.target.value)}><option>Solana</option><option>Classic</option></select>
 <button disabled={!sig||busy} onClick={()=>run(async()=>{
  const classic=chain==='Classic';signature(sig);
  const prev=records.find(x=>x.sig===sig&&!!x.classic===classic);
  const e=await rt.refresh(prev||{kind:'Lookup',sig,classic,description:chain+' receipt'});
  find('');return chain+' · '+short(sig)+' · '+e.status;
 })}>Verify receipt</button></div>{status}
 <p>Records stay in this browser profile. The latest 500 entries are retained. Exported JSON includes public addresses, amounts and transaction references. Save it privately.</p>
 <div className="cw-bar"><button disabled={!records.length} onClick={()=>rt.saveFile('solcove-activity.json',records)}>Export JSON</button>
 <button disabled={!records.length} onClick={()=>{if(confirm('Clear the local activity list? This does not clear the trading book or blockchain history.'))rt.save('cove.events',[])}}>Clear activity</button></div></Panel>
 <Panel title="Activity" tag={visible.length+' records'}><input placeholder="Filter by wallet, asset, type or status" value={filter} onChange={e=>{find(e.target.value);more(15)}}/>
 {!visible.length&&<p>No matching activity. Check a signature, set an alert or save an exchange estimate.</p>}
 {visible.slice(0,rows).map(x=><Receipt key={x.id} item={x}/>)}{rows<visible.length&&<button onClick={()=>more(rows+15)}>Load more</button>}</Panel></div>;
}
export function Board({view}){
 const {wallet,setView}=useStore();
 useRefresh('cove-data','storage','cove-wallet');
 const account=rt.active()?.publicKey.toString();
 const Comp={agent:Agent,exchange:Exchange,vault:Vault,activity:Activity}[view];
 const label={vault:'Vault',agent:'Agent',activity:'Activity',exchange:'Exchange'}[view];
 return <div className="view cw">
 <div className="cw-bar cw-head"><b>SOLCOVE / {label}</b>
 <a href={view==='activity'?'terminal.html#signing':view+'.html'}>User guide</a><a href="index.html">Board index</a>
 <button onClick={()=>setView('terminal')}>{account?short(account):'Connect in Terminal'}</button></div>
 <Comp account={account} key={view+(wallet.pubkey||'')}/></div>;
}
export * from './session.mjs';
export function Diagnostic(){
 const [run,busy,status]=useJob();
 const [data,put]=React.useState([]);
 async function test(){
  put([]);
  const checks=[['Solana',async()=>{const n=node(rt.rpc());await n.verify();return 'Verified · finalized slot '+await n.call('getSlot',{commitment:'finalized'})}],
   ['Classic',async()=>{const n=node(CLASSIC,true);await n.verify();return 'Verified · finalized slot '+await n.call('getSlot',{commitment:'finalized'})}]];
  if(rt.local){
    checks.push(['Bridge relay',async()=>{const v=await rt.bridge('relay');return v.state+' · deposits '+(v.deposits?'enabled':'off')+' · '+v.rate}]);
    checks.push(['Local network',async()=>{const v=await rt.bridge('diagnostics');return 'WireGuard · '+v.WireGuard+' Tor · '+v.Tor}]);
  }
  await Promise.all(checks.map(async ([key,fn])=>{
   const now=performance.now();let text,ok=true;
   try{text=await fn()}catch(e){ok=false;text=fail(e)}
   put(old=>[...old,{key,ok,text,ms:Math.round(performance.now()-now)}]);
  }));
 }
 return <div className="cw"><Panel title="Endpoint checks" tag={rt.local?'Browser + local service':'Browser'}>
 <p>Check genesis and slot on both networks. Each endpoint sees your connection. No wallet address is sent.</p>
 {rt.local?<p>Also read the relay, local WireGuard handshake and Tor Project exit check over local SOCKS. Results cover those checks only.</p>:<a href="download.html#companion">Check WireGuard, Tor and the bridge relay with the local companion</a>}
 <button disabled={busy} onClick={()=>run(test)}>Run endpoint checks</button>{status}
 {data.map(x=><div key={x.key} className="cw-line"><b>{x.key} · {x.ms} ms</b><span className={x.ok?'':'warn'}>{x.text}</span></div>)}
 <p>Network paths are controlled by your device. This page cannot change the VPN or verify how a wallet extension connects.</p>
 </Panel></div>;
}
