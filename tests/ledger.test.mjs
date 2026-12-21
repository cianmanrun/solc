import test from 'node:test';
import assert from 'node:assert/strict';
import {address,generateKeyPairSigner,getTransactionDecoder,getCompiledTransactionMessageDecoder} from '@solana/kit';
import {SOLC,MAIN,allocation,draft,fmt,node,receipt,sale,units} from '../src/ledger.mjs';
import {wallet,provider} from '../scripts/companion.mjs';
const genesis='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const signer=(await generateKeyPairSigner()).address;
const dest=(await generateKeyPairSigner()).address;
const sig='1'.repeat(64);
const token='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
function rpc(t,handler){
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
   const {id,method,params}=JSON.parse(opts.body);
   const result=method==='getGenesisHash'?genesis:await handler(method,params);
   return Response.json({id,jsonrpc:'2.0',result});
 });
}
test('base units are exact, including smallest values',()=>{
 for(const v of ['0','10','0.000000001','1.1000001','18446744073.709551615'])assert.equal(fmt(units(v)),v);
 for(const v of ['1e2','-0.1','1.0000001','000a','1.1.1',''])assert.throws(()=>units(v,6));
});
test('reserve caps the share and never allocates a loss',()=>{
 assert.equal(allocation(120n,100n,35n,32n,2500n).amount,3n);
 assert.equal(allocation(120n,130n,1000n,0n,2500n).amount,0n);
 assert.equal(allocation(120n,100n,0n,32n,2500n).amount,0n);
 assert.throws(()=>allocation(1n,1n,1n,1n,10001n));
});
test('rejects a mainnet response from the Classic endpoint',async t=>{
 rpc(t,()=>{});await assert.rejects(()=>node(MAIN,true).verify(),/Wrong network/);
});
test('receipt distinguishes unknown, failed and final',async t=>{
 let current=null;rpc(t,()=>({value:[current]}));
 assert.equal((await receipt(MAIN,sig)).status,'unknown');
 current={slot:3,err:{InstructionError:[0,'test']}};
 assert.equal((await receipt(MAIN,sig)).status,'failed');
 current={slot:5,err:null,confirmationStatus:'finalized'};
 assert.equal((await receipt(MAIN,sig)).status,'finalized');
});
test('sale matches signed Jupiter account and net SOLC delta',async t=>{
 const rows=n=>[{mint:SOLC,owner:signer,uiTokenAmount:{amount:String(n)}}];
 const tx={slot:302,transaction:{signatures:[sig],message:{accountKeys:[{signer:true,pubkey:signer}],instructions:[{programId:'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4'}]}},meta:{preBalances:[100],postBalances:[125],preTokenBalances:rows(50),postTokenBalances:rows(20)}};
 rpc(t,()=>tx);
 assert.deepEqual(await sale(MAIN,sig,signer),{delta:25n,sold:30n,slot:302});
 await assert.rejects(()=>sale(MAIN,sig,dest));
 tx.meta.err={InstructionError:[0,'error']};await assert.rejects(()=>sale(MAIN,sig,signer));
});
for(const asset of ['SOL','SOLC'])test('build, decode and simulate '+asset+' with no signature or broadcast',async t=>{
 const calls=[];
 rpc(t,(m,p)=>{
  calls.push(m);
  const mint=Buffer.alloc(45);mint[44]=6;
  switch(m){
   case 'getBalance':return {value:1000000000};
   case 'getAccountInfo':return {value:null};
   case 'getLatestBlockhash':return {value:{blockhash:'1'.repeat(32),lastValidBlockHeight:100}};
   case 'getMultipleAccounts':
    if(p[1].encoding==='base64')return {value:[{owner:token,data:[mint.toString('base64')]}]};
    return {value:[calls.filter(x=>x===m).length===3?{owner:token,data:{parsed:{info:{mint:SOLC,owner:signer,tokenAmount:{amount:'90000000'}}}}}:null]};
   case 'getMinimumBalanceForRentExemption':return 2039280;
   case 'getFeeForMessage':return {value:5000};
   case 'simulateTransaction':return {value:{err:null}};
   default:throw Error(m);
  }
 });
 const p=await draft(MAIN,signer,dest,asset,'0.125');
 const decoded=getTransactionDecoder().decode(p.bytes);
 const msg=getCompiledTransactionMessageDecoder().decode(decoded.messageBytes);
 assert.equal(msg.staticAccounts[0],signer);
 assert.equal(msg.instructions.length,asset==='SOL'?1:2);
 assert.ok(msg.staticAccounts.includes(dest));
 assert.equal(decoded.signatures[signer],null);
 assert.equal(calls.at(-1),'simulateTransaction');
 assert.equal(p.fee,'0.000005');
 if(asset==='SOLC')assert.equal(p.rent,'0.00203928');
 await assert.rejects(()=>draft(MAIN,signer,signer,asset,'1'));
});
test('private wallet reader keeps atomic units and uses read-only calls',async()=>{
 const monero=await wallet({coin:'XMR',account:0},async(c,m)=>({get_balance:{balance:'10000000000000001',unlocked_balance:1000},get_address:{address:'fixture'},get_height:{height:80000},get_transfers:{in:[]}}[m]));
 assert.equal(monero.values[0][1],'10000.000000000001');
 const zec=await wallet({coin:'ZEC',account:0},async(c,m)=>({z_getbalanceforaccount:{pools:{orchard:{valueZat:1}}},z_listaccounts:[{account:0,addresses:[{ua:'test'}]}],getblockcount:100}[m]));
 assert.equal(zec.values[0][1],'0.00000001');
 assert.deepEqual(zec.addresses,['test']);
 await assert.rejects(()=>wallet({coin:'USD',account:0}));
});
test('order provider checks returned payout details and blocks duplicates',async t=>{
 const old=process.env.CHANGENOW_API_KEY;
 t.after(()=>{if(old===undefined)delete process.env.CHANGENOW_API_KEY;else process.env.CHANGENOW_API_KEY=old;});
 process.env.CHANGENOW_API_KEY='unit-test';
 const input={amount:'0.5',coin:'XMR',refund:dest,address:'4'+'A'.repeat(94)};
 const payload={id:'order123',fromCurrency:'sol',toCurrency:'xmr',payinAddress:signer,payoutAddress:input.address};
 const out=await provider('order',input,async()=>Response.json(payload));
 assert.equal(out.id,payload.id);
 await assert.rejects(()=>provider('order',input),/identical/);
 await assert.rejects(()=>provider('order',{...input,amount:'0.55'},async()=>Response.json({...payload,payoutAddress:'wrong'})),/mismatch/);
});
