import {execFileSync} from 'node:child_process';
import {validMint,validFeed,signalURL,readIdentity} from '../assets/identity.js';
const args=process.argv.slice(2);
const value=args[0];
if(args.length!==1||!['--check','--probe','--clear'].includes(value)&&!validMint(value)){
  throw Error('Expected one full SOLCOVE mint, --check, --probe, or --clear.');
}
const path='repos/cianmanrun/solc/contents/identity.json';
const branch='solcove-live';
function api(args,body){
  return JSON.parse(execFileSync('gh',['api',...args],{input:body&&JSON.stringify(body),encoding:'utf8',timeout:20000}));
}
const file=api([path+'?ref='+branch]);
const before=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
if(!validFeed(before))throw Error('Unexpected live configuration. Review it before writing.');
if(value==='--check'){
 console.log('revision',before.revision,before.mint||'TBA');
 process.exit(0);
}
const mint=value==='--probe'?before.mint:value==='--clear'?'':value;
if(mint===before.mint&&value!=='--probe'){
  console.log('Already current:',mint||'TBA');
  process.exit(0);
}
const data={schema:1,revision:before.revision+1,mint};
const start=Date.now();
const result=api(['--method','PUT',path,'--input','-'],{
  message:value==='--probe'?'Check live delivery without changing the mint':mint?'Publish SOLCOVE mint':'Clear SOLCOVE mint',
  content:Buffer.from(JSON.stringify(data,null,2)+'\n').toString('base64'),
  sha:file.sha,branch
});
console.log('Committed',result.commit.sha,'revision',data.revision,'in',Date.now()-start,'ms');
const notify=fetch(signalURL,{
  method:'POST',body:'v'+data.revision,headers:{'Cache':'no','Firebase':'no'},
  signal:AbortSignal.timeout(7000),redirect:'error'
}).then(r=>{
  if(!r.ok)throw Error('HTTP '+r.status);
  console.log('Refresh signal accepted in',Date.now()-start,'ms');
}).catch(e=>console.warn('Signal unavailable. Tabs will update on their next read.',e.message));
while(Date.now()-start<22000){
  try{
    const live=await readIdentity();
    if(live.revision===data.revision&&live.mint===mint){
      console.log('Public feed verified in',Date.now()-start,'ms:',mint||'TBA');
      await notify;
      process.exit(0);
    }
  }catch{}
  await new Promise(r=>setTimeout(r,800));
}
throw Error('Commit succeeded. Public feed not yet verified. Inspect before repeating.');
