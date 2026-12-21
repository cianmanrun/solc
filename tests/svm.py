"""Offline integration check. Python requires solders 0.29.0. No RPC is contacted."""
import subprocess,base64,json,struct
from pathlib import Path
from solders.litesvm import LiteSVM
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.account import Account
from solders.transaction import VersionedTransaction
from solders.transaction_metadata import TransactionMetadata
svm=LiteSVM()
source=Keypair()
target=Keypair().pubkey()
mint=Pubkey.from_string('9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC')
token=Pubkey.from_string('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
ata=Pubkey.from_string('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
def account(key):
 return Pubkey.find_program_address([bytes(key),bytes(token),bytes(mint)],ata)[0]
src=account(source.pubkey())
dst=account(target)
svm.airdrop(source.pubkey(),2_000_000_000)
mint_data=bytes(36)+struct.pack('<QBB',10_000_000,6,1)+bytes(36)
balance_data=bytes(mint)+bytes(source.pubkey())+struct.pack('<Q',10_000_000)+bytes(36)+b'\x01'+bytes(56)
svm.set_account(mint,Account(10000000,mint_data,token))
svm.set_account(src,Account(10000000,balance_data,token))
builder="""
import {draft,MAIN,SOLC} from './src/ledger.mjs';
const [who,to,blockhash,asset,src,token]=process.argv.slice(1);
globalThis.fetch=async(_,o)=>{
 const {method,id,params:p}=JSON.parse(o.body);
 const m=Buffer.alloc(45);m[44]=6;
 const ata={owner:token,data:{parsed:{info:{mint:SOLC,owner:who,tokenAmount:{amount:'10000000'}}}}};
 const responses={getGenesisHash:'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',getAccountInfo:{value:null},
  getLatestBlockhash:{value:{blockhash,lastValidBlockHeight:100}},getBalance:{value:2000000000},
  getMultipleAccounts:{value:[p[1]?.encoding==='base64'?{owner:token,data:[m.toString('base64')]}:p[0]?.[0]===src?ata:null]},
  getFeeForMessage:{value:5000},getMinimumBalanceForRentExemption:2039280,simulateTransaction:{value:{err:null}}};
 return Response.json({id,result:responses[method]});
};
const plan=await draft(MAIN,who,to,asset,'0.125');
process.stdout.write(Buffer.from(plan.bytes).toString('base64'));
"""
for asset in ['SOL','SOLC']:
 out=subprocess.check_output(['node','--input-type=module','-e',builder,str(source.pubkey()),str(target),str(svm.latest_blockhash()),asset,str(src),str(token)],cwd=Path(__file__).parent.parent)
 msg=VersionedTransaction.from_bytes(base64.b64decode(out)).message
 signed=VersionedTransaction(msg,[source])
 result=svm.send_transaction(signed)
 assert isinstance(result,TransactionMetadata),str(result)
 if asset=='SOL':
  assert svm.get_balance(target)==125000000
 else:
  assert int.from_bytes(svm.get_account(src).data[64:72],'little')==9875000
  assert int.from_bytes(svm.get_account(dst).data[64:72],'little')==125000
 print('PASS',asset,'signed and executed on the isolated ledger, recipient delta verified')
