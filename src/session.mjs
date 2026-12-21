import {node,check,fmt,WSOL} from './ledger.mjs';

export async function chooseProvider(){
 const options=[];
 for(const [name,provider] of [['Phantom',window.phantom?.solana],['Solflare',window.solflare],['Backpack',window.backpack?.solana||window.backpack],['Coinbase',window.coinbaseSolana],['Glow',window.glowSolana],['Brave',window.braveSolana],['Solana wallet',window.solana]]){
   if(typeof provider?.connect==='function'&&typeof provider.signTransaction==='function'&&!options.some(x=>x.provider===provider))options.push({name,provider});
 }
 if(options.length<2)return options[0]?.provider;
 return new Promise((resolve,reject)=>{
   const dialog=document.createElement('dialog');
   dialog.className='cw wallet-picker';
   const heading=document.createElement('h3');
   heading.textContent='Connect a Solana wallet';
   const desc=document.createElement('p');
   desc.textContent='Share your public address. Every transfer requires a separate approval.';
   dialog.append(heading,desc);
   options.forEach(({name},i)=>{
     const b=document.createElement('button');b.textContent=name;b.onclick=()=>dialog.close(String(i));dialog.append(b);
   });
   const cancel=document.createElement('button');
   cancel.textContent='Cancel';cancel.onclick=()=>dialog.close();
   dialog.append(cancel);
   dialog.onclose=()=>{dialog.remove();const picked=options[dialog.returnValue];if(picked)resolve(picked.provider);else reject(Error('Connection canceled.'))};
   document.body.append(dialog);dialog.showModal();
 });
}
export async function confirmSwap(url,sig,height){
 const {call,verify}=node(url);await verify();
 for(let i=0;i<24;i++){
   const status=(await call('getSignatureStatuses',[sig],{searchTransactionHistory:true})).value[0];
   if(status&&(status.err||['confirmed','finalized'].includes(status.confirmationStatus)))return {value:status};
   if(!status&&i%4===3&&await call('getBlockHeight',{commitment:'confirmed'})>height)break;
   await new Promise(r=>setTimeout(r,1800));
 }
 throw Error('No conclusive result. Check Activity.');
}
export async function reconcile(url,t){
 const {verify,call}=node(url);await verify();
 const tx=await call('getTransaction',t.signature,{commitment:'confirmed',encoding:'jsonParsed',maxSupportedTransactionVersion:0});
 check(tx?.meta&&!tx.meta.err&&tx.transaction.signatures[0]===t.signature,'Receipt unavailable.');
 const {meta}=tx;
 const payer=tx.transaction.message.accountKeys[0];
 check(payer?.pubkey===t.wallet&&payer.signer,'Wrong account.');
 function delta(mint){
  if(mint===WSOL)return (meta.postBalances[0]-meta.preBalances[0])/1e9;
  const sum=rows=>rows.filter(r=>r.owner===t.wallet&&r.mint===mint).reduce((a,b)=>a+Number(fmt(b.uiTokenAmount.amount,b.uiTokenAmount.decimals)),0);
  return sum(meta.postTokenBalances)-sum(meta.preTokenBalances);
 }
 const spent=-delta(t.in_mint),received=delta(t.out_mint);
 check(spent>0&&received>0,'Could not reconcile wallet movements.');
 return {...t,quoted_in:t.in_amount,quoted_out:t.out_amount,in_amount:spent,out_amount:received,
   in_usd:t.in_usd==null?null:t.in_usd*spent/t.in_amount,out_usd:t.out_usd==null?null:t.out_usd*received/t.out_amount,
   fee:meta.fee,slot:tx.slot,actual:true};
}
