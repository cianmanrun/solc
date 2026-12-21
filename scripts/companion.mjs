import {relay,diagnostics} from './network.mjs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const deny=(ok,message)=>{if(!ok)throw Error(message)};
function decimal(n,d){
  deny(/^\d+$/.test(String(n)),'Unexpected wallet amount.');
  const digits=String(n).padStart(d+1,'0');
  return (digits.slice(0,-d)+'.'+digits.slice(-d)).replace(/\.?0+$/,'');
}
// Pass RPC credentials to curl over stdin only. No shell, proxy, redirect or user-controlled URL.
async function walletCall(coin,method,params){
 const login=process.env[coin+'_RPC_LOGIN'];
 const port=Number(process.env[coin+'_RPC_PORT']||(coin==='XMR'?18083:8232));
 deny(login&&/^[^:\s]+:.+$/.test(login)&&!(/[\x00-\x1f]/.test(login)),'Set '+coin+'_RPC_LOGIN in the companion environment first.');
 deny(Number.isInteger(port)&&port>1023&&port<=65535,'Invalid wallet RPC port.');
 const url='http://127.0.0.1:'+port+(coin==='XMR'?'/json_rpc':'/');
 const body=JSON.stringify({jsonrpc:coin==='XMR'?'2.0':'1.0',id:randomUUID(),method,params});
 const data=await new Promise((resolve,reject)=>{
   const flags=['-q','--config','-','--noproxy','*','--max-time','20','--silent','--fail','--header','Content-Type: application/json','--data-binary',body,url];
   const p=spawn(process.platform==='win32'?'curl.exe':'curl',flags,{windowsHide:true,stdio:['pipe','pipe','ignore']});
   let result='';
   p.stdout.setEncoding('utf8');
   p.stdout.on('data',chunk=>{result+=chunk;if(result.length>8e6)p.kill()});
   p.on('error',()=>reject(Error('Wallet access requires curl.')));
   p.on('close',code=>code===0?resolve(result):reject(Error('Cannot read '+coin+' wallet. Check the RPC service, port and credentials.')));
   p.stdin.on('error',()=>{});
   p.stdin.end('user = "'+login.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"\n'+(coin==='XMR'?'digest':'basic')+'\n');
 });
 const response=JSON.parse(data,(k,v,ctx)=>typeof v==='number'&&Number.isInteger(v)&&!Number.isSafeInteger(v)?ctx.source:v);
 deny(!response.error&&response.result!=null,'Wallet rejected '+method+'. Check the selected account.');
 return response.result;
}
export async function wallet({coin,account},call=walletCall){
 deny(['XMR','ZEC'].includes(coin)&&Number.isSafeInteger(account)&&account>=0&&account<100000,'Invalid currency or account.');
 const get=(m,p)=>call(coin,m,p);
 if(coin==='XMR'){
   const arg={account_index:account};
   const balance=await get('get_balance',arg);
   const address=await get('get_address',arg);
   const {height}=await get('get_height',{});
   const transfers=await get('get_transfers',{...arg,in:true,filter_by_height:true,min_height:Math.max(0,height-10000)});
   return {coin,account,height,values:[['Balance',decimal(balance.balance,12)],['Unlocked',decimal(balance.unlocked_balance,12)]],
    addresses:[address.address],rows:(transfers.in||[]).slice(-10).reverse().map(t=>decimal(t.amount,12)+' XMR · '+t.txid+' · '+t.confirmations+' confirmations')};
 }
 const balance=await get('z_getbalanceforaccount',[account,1]);
 const addresses=(await get('z_listaccounts',[])).find(a=>a.account===account)?.addresses||[];
 const height=await get('getblockcount',[]);
 return {coin,account,height,values:Object.entries(balance.pools).map(([name,p])=>[name,decimal(p.valueZat,8)]),addresses:addresses.slice(-5).map(a=>a.ua).filter(Boolean),rows:[]};
}
const orders=new Map();
export async function provider(action,input,api=fetch){
 const key=process.env.CHANGENOW_API_KEY;
 deny(key,'Set CHANGENOW_API_KEY on the local service before using provider orders.');
 const create=action==='order';
 deny(create||action==='status'&&/^[\da-zA-Z-]{4,80}$/.test(input.id),'Invalid order reference.');
 const {coin,amount,address,refund}=input;
 let body,ref;
 if(create){
  deny(['XMR','ZEC'].includes(coin)&&typeof amount==='string'&&/^\d{1,10}(\.\d{1,9})?$/.test(amount)&&Number(amount)>0,'Invalid order amount or currency.');
  deny(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(refund)&&typeof address==='string'&&
    (coin==='XMR'?/^[48][1-9A-HJ-NP-Za-km-z]{94}$/:/^(t[13][1-9A-HJ-NP-Za-km-z]{33}|(?:zs|u)1[a-z0-9]{60,400})$/).test(address),'Check the payout type and refund address.');
  body=JSON.stringify({fromCurrency:'sol',fromNetwork:'sol',toCurrency:coin.toLowerCase(),toNetwork:coin.toLowerCase(),fromAmount:amount,address,refundAddress:refund,flow:'standard',type:'direct'});
  ref=body;
  for(const [k,v] of orders)if(v<Date.now()-600000)orders.delete(k);
  deny(!orders.has(ref),'An identical request was made recently. Check your provider account before retrying.');
  orders.set(ref,Date.now());
 }
 const response=await api('https://api.changenow.io/v2/exchange'+(create?'':'/by-id?id='+encodeURIComponent(input.id)),{
   method:create?'POST':'GET',headers:{'x-changenow-api-key':key,'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(18000),body});
 deny(response.ok,'Provider returned HTTP '+response.status+'. Check supported destinations, limits and order history.');
 const r=await response.json();
 deny(r.id&&(create?r.payoutAddress===address&&r.payinAddress&&r.fromCurrency==='sol'&&r.toCurrency===coin.toLowerCase():r.id===input.id),'Order mismatch. Check provider history before depositing.');
 const keys=['id','status','fromAmount','toAmount','expectedAmountFrom','expectedAmountTo','fromCurrency','toCurrency','payinAddress','payinExtraId','payoutAddress','refundAddress','payinHash','payoutHash','updatedAt'];
 return Object.fromEntries(keys.filter(k=>['string','number'].includes(typeof r[k])).map(k=>[k,r[k]]));
}
export async function handle(request,response,path,origin){
 response.setHeader('Content-Type','application/json');
 response.setHeader('Cache-Control','no-store');
 if(request.method!=='POST'||request.headers.origin!==origin||request.headers['x-solcove']!=='local'||request.headers['content-type']!=='application/json'){
   response.writeHead(403).end('{"message":"Same-origin POST required."}');return;
 }
 try{
   let data='';
   for await(const part of request){data+=part;deny(data.length<=4096,'Request too large.');}
   const input=JSON.parse(data);
   deny(input&&typeof input==='object','Invalid JSON.');
   const result=path==='/api/relay'?await relay():path==='/api/diagnostics'?await diagnostics():path==='/api/wallet'?await wallet(input):await provider(path.slice(5),input);
   response.end(JSON.stringify(result));
 }catch(e){
   const msg=e.constructor===Error?e.message:'Service unavailable. Review the companion configuration and provider history.';
   response.writeHead(400).end(JSON.stringify({message:msg}));
 }
}
