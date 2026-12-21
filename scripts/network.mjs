import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run=promisify(execFile);
export async function diagnostics(){
 const output={};
 // Query operating-system tools only on explicit local request. No configuration changes.
 try{
   const tool=process.platform==='win32'?'wg.exe':'wg';
   const opts={windowsHide:true,timeout:4000,maxBuffer:65536};
   const {stdout:names}=await run(tool,['show','interfaces'],opts);
   const {stdout:peers}=await run(tool,['show','all','latest-handshakes'],opts);
   const last=Math.max(0,...peers.split('\n').map(x=>Number(x.trim().split(/\s+/).pop())||0));
   output.WireGuard=(names.trim()||'No active interface')+(last?' · last handshake '+new Date(last*1000).toISOString():'');
 }catch{output.WireGuard='Interface data unavailable. Check the WireGuard application.';}
 const port=Number(process.env.SOLCOVE_TOR_PORT||9050);
 if(![9050,9150].includes(port))throw Error('Use a local Tor SOCKS port of 9050 or 9150.');
 try{
   const {stdout}=await run(process.platform==='win32'?'curl.exe':'curl',['-q','--noproxy','','--silent','--fail','--max-time','7','--socks5-hostname','127.0.0.1:'+port,'https://check.torproject.org/api/ip'],{windowsHide:true,timeout:9000,maxBuffer:8192});
   const result=JSON.parse(stdout);
   output.Tor=result.IsTor?'Test request used a Tor exit · '+result.IP:'No Tor exit confirmed.';
 }catch{output.Tor='No verified SOCKS route on port '+port+'.';}
 return output;
}


const SOLC='9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC';
function check(ok,message){if(!ok)throw Error(message);}
export async function relay(){
 const r=await fetch('https://solanaclassic.io/api/bridge/status',{signal:AbortSignal.timeout(9000),redirect:'error'});
 check(r.ok,'Cannot read official bridge status.');
 const data=await r.json();
 check(data.mint===SOLC&&data.mode==='production'&&data.destinationGenesis==='DnysGa3U88dFuyTKMS9JzoP1sWRpJATw5GvcBYunrGPd'&&data.sourceGenesis==='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','Unexpected bridge network.');
 return {state:data.state,deposits:data.depositsEnabled,rate:data.rate};
}
