import {
 address, createNoopSigner, createTransactionMessage, setTransactionMessageFeePayer,
 setTransactionMessageLifetimeUsingBlockhash, appendTransactionMessageInstructions,
 compileTransaction, getTransactionEncoder, getBase58Encoder, getBase58Decoder, isOffCurveAddress
} from '@solana/kit';
import {findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction} from '@solana-program/token';
import {getTransferSolInstruction} from '@solana-program/system';

export const SOLC='9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC';
export const WSOL='So11111111111111111111111111111111111111112';
export const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const MAIN='https://solana-rpc.publicnode.com';
export const CLASSIC='https://solanaclassic.io/rpc';
const genesis=['5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','DnysGa3U88dFuyTKMS9JzoP1sWRpJATw5GvcBYunrGPd'];
export const check=(ok,msg)=>{if(!ok) throw Error(msg)};
export const owner=x=>address(x.trim());
export function signature(x){
  check(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(x)&&getBase58Encoder().encode(x).length===64,'Enter a complete transaction signature.');
  return x;
}
export function units(s,d=9){
  const [l,f='']=String(s).trim().split('.');
  check(/^(?:\d+|\d*\.\d+)$/.test(String(s).trim())&&f.length<=d&&l.length<=20,'Use a decimal amount with at most '+d+' places.');
  const n=BigInt((l||'0')+f.padEnd(d,'0'));
  check(n<=18446744073709551615n,'Amount too large.');
  return n;
}
export function fmt(n,d=9){
  n=BigInt(n);
  if(n<0n)return '-'+fmt(-n,d);
  const digits=n.toString().padStart(d+1,'0');
  return d?(digits.slice(0,-d)+'.'+digits.slice(-d)).replace(/\.?0+$/,''):digits;
}
export async function json(url,opts={}){
  const r=await fetch(url,{referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000),...opts});
  const data=await r.json().catch(()=>null);
  check(r.ok&&data!=null, data?.message||'Provider returned HTTP '+r.status);
  return data;
}
const f={commitment:'finalized'};
export function node(url=MAIN,classic=false){
  const endpoint=new URL(url||MAIN);
  check(endpoint.protocol==='https:'||['127.0.0.1','localhost'].includes(endpoint.hostname),'Use an HTTPS RPC endpoint.');
  let id=0;
  const call=async(method,...params)=>{
    const req=++id;
    const {result,error,id:reply}=await json(endpoint.href,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:req,method,params})});
    check(!error&&reply===req&&result!==undefined,error?.message||'Invalid RPC reply.');
    return result;
  };
  const verify=async()=>check(await call('getGenesisHash')===genesis[Number(classic)],'Wrong network. Check the RPC endpoint.');
  return {call,verify};
}
export async function tokenMap(call,who,mints){
  const mintInfo=await call('getMultipleAccounts',mints,{...f,encoding:'base64',dataSlice:{offset:0,length:45}});
  const atas=await Promise.all(mints.map(async(mint,i)=>{
    const data=mintInfo.value[i];
    check(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].includes(data?.owner),'Unexpected token program.');
    const decimals=atob(data.data[0]).charCodeAt(44);
    check(Number.isInteger(decimals)&&decimals<=20&&(mint!==SOLC||decimals===6),'Unexpected token decimals.');
    const [ata]=await findAssociatedTokenPda({owner:who,mint,tokenProgram:data.owner});
    return {mint,ata,decimals,program:data.owner};
  }));
  const {value}=await call('getMultipleAccounts',atas.map(t=>t.ata),{...f,encoding:'jsonParsed'});
  return atas.map((t,i)=>{
    const info=value[i]?.data?.parsed?.info;
    check(value[i]===null||info?.owner===who&&info.mint===t.mint&&value[i]?.owner===t.program,'Token account mismatch.');
    return {...t,raw:BigInt(info?.tokenAmount?.amount??0),exists:!!info};
  });
}
export async function snapshot(url,who,classic=false){
  const {verify,call}=node(url,classic);
  await verify();
  const [balance,tokens]=await Promise.all([call('getBalance',owner(who),f),classic?[]:tokenMap(call,who,[SOLC,USDC])]);
  check(Number.isSafeInteger(balance.value),'Balance exceeds safe browser precision.');
  return {account:who,slot:balance.context.slot,raw:BigInt(balance.value),tokens};
}
export async function receipt(url,sig,classic=false){
  signature(sig);
  const {verify,call}=node(url,classic);
  await verify();
  const status=(await call('getSignatureStatuses',[sig],{searchTransactionHistory:true})).value[0];
  if(!status)return {status:'unknown'};
  if(status.err)return {status:'failed',slot:status.slot,detail:JSON.stringify(status.err)};
  return {status:status.confirmationStatus||'processed',slot:status.slot};
}
export async function sale(url,sig,who){
  signature(sig);owner(who);
  const {call,verify}=node(url);
  await verify();
  const tx=await call('getTransaction',sig,{...f,encoding:'jsonParsed',maxSupportedTransactionVersion:0});
  check(tx&&tx.meta&&!tx.meta.err&&tx.transaction.signatures[0]===sig,'A successful finalized sale is required.');
  const {meta,transaction:{message}}=tx;
  const index=message.accountKeys.findIndex(k=>k.pubkey===who&&k.signer);
  check(index===0&&message.instructions.some(i=>i.programId==='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'),'Expected your wallet to pay for a Jupiter swap.');
  const sum=rows=>rows.filter(r=>r.owner===who&&r.mint===SOLC).reduce((n,r)=>n+BigInt(r.uiTokenAmount.amount),0n);
  const sold=sum(meta.preTokenBalances)-sum(meta.postTokenBalances);
  const delta=BigInt(meta.postBalances[index])-BigInt(meta.preBalances[index]);
  check(sold>0n&&delta>0n&&[meta.postBalances[index],meta.preBalances[index]].every(Number.isSafeInteger),'No net SOLC sale for SOL found.');
  return {sold,delta,slot:tx.slot};
}
export function allocation(delta,cost,raw,reserve,bps){
  check([delta,cost,raw,reserve,bps].every(x=>typeof x==='bigint'&&x>=0n)&&bps<=10000n,'Check the rule inputs.');
  const net=delta>cost?delta-cost:0n;
  const available=raw>reserve?raw-reserve:0n;
  const share=net*bps/10000n;
  return {net,available,share,amount:share<available?share:available};
}
export async function draft(url,who,to,asset,amount){
  who=owner(who);to=owner(to);
  check(who!==to&&!isOffCurveAddress(to),'Use another on-curve wallet address.');
  const signer=createNoopSigner(who);
  const raw=units(amount,asset==='SOL'?9:6);
  check(raw>0n&&['SOL','SOLC'].includes(asset),'Enter a positive SOL or SOLC amount.');
  const {call,verify}=node(url);
  await verify();
  const [bal,target,{value:lifetime}]=await Promise.all([call('getBalance',who,f),call('getAccountInfo',to,{encoding:'base64',...f,dataSlice:{offset:0,length:0}}),call('getLatestBlockhash',{commitment:'confirmed'})]);
  check(!target.value||!target.value.executable&&target.value.owner==='11111111111111111111111111111111','Recipient must be a wallet, not a program or token account.');
  let instructions=[],extra=0n;
  if(asset==='SOL'){
    instructions.push(getTransferSolInstruction({source:signer,destination:to,amount:raw}));
  }else{
    const [[src],[dst]]=await Promise.all([tokenMap(call,who,[SOLC]),tokenMap(call,to,[SOLC])]);
    check(src.raw>=raw,'Insufficient SOLC in the associated account.');
    if(!dst.exists){
      extra=BigInt(await call('getMinimumBalanceForRentExemption',165));
      instructions.push(getCreateAssociatedTokenIdempotentInstruction({payer:signer,ata:dst.ata,owner:to,mint:SOLC,tokenProgram:src.program}));
    }
    instructions.push(getTransferCheckedInstruction({source:src.ata,mint:SOLC,destination:dst.ata,authority:signer,amount:raw,decimals:6},{programAddress:src.program}));
  }
  const message=appendTransactionMessageInstructions(instructions,setTransactionMessageLifetimeUsingBlockhash({...lifetime,lastValidBlockHeight:BigInt(lifetime.lastValidBlockHeight)},setTransactionMessageFeePayer(who,createTransactionMessage({version:0}))));
  const tx=compileTransaction(message);
  const bytes=getTransactionEncoder().encode(tx);
  const encoded=x=>btoa(String.fromCharCode(...x));
  const fee=(await call('getFeeForMessage',encoded(tx.messageBytes),{commitment:'confirmed'})).value;
  check(Number.isSafeInteger(fee)&&Number.isSafeInteger(bal.value)&&BigInt(bal.value)>=BigInt(fee)+extra+(asset==='SOL'?raw:0n),'Balance or network fee unavailable, or insufficient SOL.');
  const {value:sim}=await call('simulateTransaction',encoded(bytes),{encoding:'base64',sigVerify:false,commitment:'confirmed'});
  check(!sim.err,'Simulation failed. '+JSON.stringify(sim.err));
  return {bytes,fee:fmt(fee),rent:fmt(extra),who,to,asset,amount,url,until:Date.now()+45000,block:lifetime.lastValidBlockHeight};
}
export function same(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
export function signatureOf(tx){return getBase58Decoder().decode(tx.signatures[0]);}
