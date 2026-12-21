import {reconcile} from './session.mjs';
import {MAIN, SOLC, USDC, WSOL, check, fmt, json, node, receipt, same, signatureOf, tokenMap} from './ledger.mjs';
export const local=['127.0.0.1','localhost'].includes(location.hostname);
export const rpc=()=>load('bb.settings.browser',{})['solana.rpc_url']||MAIN;
export function load(key,fallback){
 try {return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}
}
export function save(key,value){
 localStorage.setItem(key,JSON.stringify(value));
 window.dispatchEvent(new Event('cove-data'));
}
export function history(){return load('cove.events',[]);}
export function log(kind,description,fields={}){
 const entries=history();
 const record={kind,description,ts:Date.now(),id:crypto.randomUUID(),...fields};
 const next=entries.filter(x=>!record.sig||x.sig!==record.sig||!!x.classic!==!!record.classic);
 save('cove.events',[record,...next].slice(0,500));
 return record;
}
export async function refresh(entry){
 const res=await receipt(entry.classic?'https://solanaclassic.io/rpc':rpc(),entry.sig,entry.classic);
 if(!entry.classic&&['confirmed','finalized','failed'].includes(res.status)){
   const trades=load('bb.trades.browser',[]);
   const t=trades.find(t=>t.signature===entry.sig);
   if(t){
     const next=t.actual||res.status==='failed'?t:await reconcile(rpc(),t).catch(()=>t);
     const latest=load('bb.trades.browser',[]);
     save('bb.trades.browser',latest.map(x=>x.signature===entry.sig?{...next,status:res.status==='failed'?'failed':'confirmed'}:x));
     if(next.actual)entry={...entry,description:next.in_amount+' '+next.in_symbol+' → '+next.out_amount+' '+next.out_symbol+' · wallet deltas including rent and fees'};
   }
 }
 return log(entry.kind,entry.description,{...entry,...res,checked:Date.now()});
}
export function saveFile(name,data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export async function reference(amount,coin){
 check(['XMR','ZEC'].includes(coin),'Unsupported currency.');
 const pair='sol_'+coin.toLowerCase();
 const base='https://api.changenow.io/v1/';
 const min=await json(base+'min-amount/'+pair);
 check(Number(min.minAmount)>0,'This route is unavailable.');
 check(+amount>=+min.minAmount,'Minimum for '+coin+' is '+min.minAmount+' SOL.');
 const q=await json(base+'exchange-amount/'+encodeURIComponent(amount)+'/'+pair);
 check(+q.estimatedAmount>0,'Provider returned no estimate.');
 return {coin,amount,min:min.minAmount,out:q.estimatedAmount,forecast:q.transactionSpeedForecast,warning:q.warningMessage,at:Date.now()};
}
export async function bridge(action,data={}){
 check(local,'Open the local companion to access wallet services.');
 return json('/api/'+action,{method:'POST',headers:{'content-type':'application/json','x-solcove':'local'},body:JSON.stringify(data)});
}
let wallet=null,unhook=()=>{},busy=false;
export function active(){return wallet;}
export function register(value,provider,onLost){
 unhook();
 wallet=value;
 const lost=()=>{
   if(wallet!==value)return;
   wallet=null;
   unhook();
   onLost();
   dispatchEvent(new Event('cove-wallet'));
 };
 const change=k=>{if(k?.toString()!==value.publicKey.toString())lost();};
 provider?.on?.('accountChanged',change);
 provider?.on?.('disconnect',lost);
 unhook=()=>{provider?.removeListener?.('accountChanged',change);provider?.removeListener?.('disconnect',lost);};
 dispatchEvent(new Event('cove-wallet'));
}
export function clearWallet(){unhook();wallet=null;dispatchEvent(new Event('cove-wallet'));}
export async function submit(plan,Versioned){
 check(!busy,'A wallet request is already pending.');
 busy=true;
 try{
   const current=active();
   check(current?.publicKey.toString()===plan.who,'Reconnect the reviewed wallet.');
   check(rpc()===plan.url,'RPC changed. Review again.');
   const {verify,call}=node(plan.url);await verify();
   check(Date.now()<plan.until,'Preview expired. Build another transfer.');
   const tx=Versioned.deserialize(plan.bytes);
   const before=tx.message.serialize().slice();
   const signed=await current.signTransaction(tx);
   check(active()===current&&same(before,signed.message.serialize()),'Account or signed message changed. Nothing submitted.');
   check(Date.now()<plan.until&&await call('getBlockHeight',{commitment:'confirmed'})<=plan.block,'Blockhash expired. Review again.');
   check(signed.signatures[0].some(Boolean),'Wallet did not sign.');
   const sig=signatureOf(signed);
   const entry=log('Transfer',plan.amount+' '+plan.asset+' to '+plan.to,{sig,wallet:plan.who,status:'signed',proposal:plan.proposal});
   try{
     const actual=await call('sendTransaction',btoa(String.fromCharCode(...signed.serialize())),{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:2});
     check(actual===sig,'Signature mismatch.');
     log(entry.kind,entry.description,{...entry,status:'submitted'});
   }catch(e){
     log(entry.kind,entry.description,{...entry,status:'unknown'});
     throw Error('Submission uncertain. Check Activity before retrying. '+e.message);
   }
   return sig;
 }finally{busy=false;}
}
export function checkOrder(q,input,output,amount,slippage){
 check(q.inputMint===input&&q.outputMint===output&&q.inAmount===String(amount)&&q.swapMode==='ExactIn'&&q.slippageBps===slippage,'Quote changed. Request another quote.');
 check(BigInt(q.otherAmountThreshold)>0n&&BigInt(q.otherAmountThreshold)*10000n>=BigInt(q.outAmount)*BigInt(10000-slippage)-10000n,'Minimum output is outside the requested limit.');
 check(Number.isInteger(slippage)&&slippage>=0&&slippage<=5000,'Invalid slippage.');
}
export async function beforeSwap(tx,w,order,api,req){
 check(active()===w&&tx.message.staticAccountKeys[0].toString()===w.publicKey.toString()&&tx.message.header.numRequiredSignatures===1,'Unexpected signer. Request a new route.');
 check(api==='https://lite-api.jup.ag'||api==='https://api.jup.ag','Use a standard Jupiter endpoint for signing.');
 check(Date.now()-order.quotedAt<45000,'Old quote. Refresh the amount first.');
 const {call,verify}=node(rpc());
 await verify();
 const {value:sim}=await call('simulateTransaction',btoa(String.fromCharCode(...tx.serialize())),{encoding:'base64',sigVerify:false,commitment:'confirmed'});
 check(!sim.err,'Simulation failed. '+JSON.stringify(sim.err));
 check(active()===w&&Date.now()-order.quotedAt<45000,'Account or quote changed.');
 check(confirm(['Solana mainnet · Jupiter',req.wallet,'Spend '+req.in_amount+' '+req.in_symbol,req.in_mint,'Expected '+req.out_amount+' '+req.out_symbol,req.out_mint,'Minimum '+fmt(order.otherAmountThreshold,req.outputDecimals)+' '+req.out_symbol,'Slippage '+req.slippage_bps+' bps · Check all wallet instructions and fees.'].join('\n')),'Review canceled.');
 return tx.message.serialize().slice();
}
export async function balances(connection,key,known){
 // Public RPC providers may disable indexed scans. Read the canonical accounts directly in that case.
 try{
   const rows=(await Promise.all(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].map(async(program,i)=>{
     const {value}=await connection.getParsedTokenAccountsByOwner(key,{programId:new key.constructor(program)});
     return value.map(t=>t.account.data.parsed.info).filter(t=>t.tokenAmount.uiAmount>0).map(t=>({mint:t.mint,amount:t.tokenAmount.uiAmount,decimals:t.tokenAmount.decimals,program:i?'token2022':'token'}));
   }))).flat();
   return rows;
 } catch{
   const {call,verify}=node(connection.rpcEndpoint);await verify();
   const mints=[...new Set([SOLC,USDC,...known.filter(x=>x&&x!==WSOL)])].slice(0,16);
   return (await tokenMap(call,key.toString(),mints)).filter(t=>t.raw>0n).map(t=>({mint:t.mint,amount:Number(fmt(t.raw,t.decimals)),decimals:t.decimals,program:t.program.startsWith('Tokenz')?'token2022':'token'}));
 }
}
export function recordTrade(t){
 if(!t.signature)return;
 const row=log('Swap',t.in_amount+' '+t.in_symbol+' → '+t.out_symbol+' (quoted '+t.out_amount+')',{wallet:t.wallet,sig:t.signature,status:t.status});
 if(t.status==='confirmed')refresh(row).catch(()=>{});
}
export let destination='XMR';
export function chooseRoute(coin){destination=coin;}
export function watch(){
 let running=false;
 async function poll(){
  if(running||document.hidden)return;
  running=true;
  try{
   for(const entry of history().filter(x=>x.sig&&['submitted','pending','confirmed','signed','unknown'].includes(x.status)&&Date.now()-x.ts<600000).slice(0,4))await refresh(entry).catch(()=>{});
   const rules=load('cove.rules',[]).filter(r=>r.enabled);
   if(!rules.length)return;
   const data=await json('https://lite-api.jup.ag/tokens/v2/search?query='+SOLC);
   const price=Number(data.find(t=>t.id===SOLC)?.usdPrice);
   check(price>0,'No market data.');
   const now=load('cove.rules',[]);
   for(const r of now){
    if(!r.enabled||!(r.side==='above'?price>=r.price:price<=r.price))continue;
    r.enabled=false;r.triggered=Date.now();r.last=price;
    log('Alert','SOLC '+r.side+' $'+r.price+' · $'+price,{status:'triggered'});
    window.dispatchEvent(new CustomEvent('cove-alert',{detail:'SOLC '+r.side+' $'+r.price}));
   }
   save('cove.rules',now);
   window.dispatchEvent(new CustomEvent('cove-price',{detail:{price,ts:Date.now()}}));
  }catch(e){window.dispatchEvent(new CustomEvent('cove-price',{detail:{error:e.message}}));}finally{running=false;}
 }
 setInterval(poll,30000);
 window.addEventListener('cove-check',poll);document.addEventListener('visibilitychange',poll);poll();
}
