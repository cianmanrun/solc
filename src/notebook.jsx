import {saveFile} from './runtime.mjs';
const db='cove.notebook.v1';
const bytes=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
const encode=x=>btoa(String.fromCharCode(...new Uint8Array(x)));
const text=new TextEncoder();
const aad=text.encode('SOLCOVE address book v1');
async function derive(secret,salt){
 const material=await crypto.subtle.importKey('raw',text.encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(items,key,salt){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,text.encode(JSON.stringify(items)));
 const v={version:1,iv:encode(iv),salt:encode(salt),box:encode(payload)};
 localStorage.setItem(db,JSON.stringify(v));
}
export function Notebook({lib:React,Panel}){
 const [session,set]=React.useState(null);
 const [pass,edit]=React.useState('');
 const [repeat,again]=React.useState('');
 const [error,message]=React.useState('');
 const [busy,lock]=React.useState(false);
 const [file,select]=React.useState(null);
 const [name,label]=React.useState('');
 const [coin,pick]=React.useState('SOL');
 const [value,change]=React.useState('');
 const present=!!localStorage.getItem(db);
 function clear(){edit('');again('');set(null);label('');change('');message('');select(null);}
 React.useEffect(()=>{
  if(!session)return;
  const t=setTimeout(clear,300000);
  const listener=e=>{if(e.key===db)clear()};
  window.addEventListener('storage',listener);
  return ()=>{clearTimeout(t);window.removeEventListener('storage',listener)};
 },[session]);
 async function run(fn){
  try{lock(true);message('');await fn();}catch(e){message(e.name==='OperationError'?'Incorrect passphrase or invalid backup.':e.message);}finally{lock(false);}
 }
 async function open(){
  if(file&&file.size>90000)throw Error('Backup too large.');
  const raw=file?await file.text():localStorage.getItem(db);
  if(file&&(!raw||raw.length>90000))throw Error('Invalid file.');
  if(!raw&&(pass.length<12||pass!==repeat))throw Error('Choose a matching passphrase with at least 12 characters.');
  const data=raw?JSON.parse(raw):null;
  const salt=data?bytes(data.salt):crypto.getRandomValues(new Uint8Array(16));
  const key=await derive(pass,salt);
  let items=[];
  if(data){
   const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(data.iv),additionalData:aad},key,bytes(data.box));
   items=JSON.parse(new TextDecoder().decode(decrypted));
   if(data.version!==1||!Array.isArray(items)||items.length>100)throw Error('Invalid address book.');
  }
  if(file&&present&&!confirm('Replace this browser’s address book with the decrypted backup?'))return;
  if(!data||file)await seal(items,key,salt);
  set({key,salt,items});edit('');again('');select(null);
 }
 async function update(items){
  if(items.length>100)throw Error('Export and remove old entries first.');
  await seal(items,session.key,session.salt);set({...session,items});label('');change('');
 }
 const pattern={SOL:/^[1-9A-HJ-NP-Za-km-z]{32,44}$/,XMR:/^[48][1-9A-HJ-NP-Za-km-z]{94}$/,ZEC:/^(t[13][1-9A-HJ-NP-Za-km-z]{33}|(?:zs|u)1[a-z0-9]{60,400})$/};
 return <Panel title="Encrypted address book" tag={session?'Open · 5 min':'Local only'}>
 <p>Public receiving addresses only. No seeds or signing keys. Labels are protected at rest with AES-GCM. Check addresses in the receiving wallet before use.</p>
 {!session?<><label>Passphrase<input type="password" autoComplete="off" value={pass} onChange={e=>edit(e.target.value)}/></label>
 {!present&&!file&&<label>Confirm passphrase<input type="password" autoComplete="off" value={repeat} onChange={e=>again(e.target.value)}/></label>}
 <button disabled={busy||!pass} onClick={()=>run(open)}>{file?'Verify and restore':present?'Unlock':'Create address book'}</button>
 <label>Restore encrypted JSON<input type="file" accept=".json" onChange={e=>select(e.target.files[0])}/></label>
 <div className="dim">No password reset. Export a backup before clearing browser data.</div></>:<>
 <div className="cw-bar"><input placeholder="Label" value={name} maxLength={40} onChange={e=>label(e.target.value)}/><select value={coin} onChange={e=>pick(e.target.value)}>{Object.keys(pattern).map(x=><option key={x}>{x}</option>)}</select></div>
 <input value={value} onChange={e=>change(e.target.value.trim())} placeholder="Public receiving address"/>
 <div className="cw-bar"><button disabled={busy||!name.trim()||!value} onClick={()=>run(async()=>{
 if(!pattern[coin].test(value))throw Error('Check address format and network.');
 await update([...session.items,{name,value,coin}]);
 })}>Save address</button><button onClick={()=>saveFile('solcove-addresses.json',JSON.parse(localStorage.getItem(db)))}>Encrypted backup</button>
 <button onClick={clear}>Lock</button></div>
 {session.items.map((v,i)=><div className="cw-line" key={i}>{v.name} · {v.coin}<p>{v.value}</p><button onClick={()=>run(async()=>{await navigator.clipboard.writeText(v.value);message('Copied.')})}>Copy</button> <button onClick={()=>run(()=>update(session.items.filter((_,n)=>i!==n)))}>Remove</button></div>)}</>}
 <div aria-live="polite">{error}</div></Panel>;
}
