import {parse,encode} from './record.mjs';
const key='svecha.dojo63.delivery';
export function invitation(hash){
 const m=/^(P(?:0[1-9]|1[0-9]|20))\.([a-zA-Z0-9_-]{32})$/.exec(hash);
 return m?{ref:m[1],invite:m[2]}:null;
}
// Consent exists only for a numbered run. Guest play has no reporting endpoint calls.
export function transfer({get,save,clear,change,send=fetch,random=crypto}){
 let link,active=false,timer,again=false;
 try{
  const {ref,invite,browser,consent,action,revision,record,pending}=JSON.parse(get(key));
  const validSave=consent==='v63.1'&&action==='save'&&(revision===0?record===''&&!pending:parse(record)?.id===ref);
  const validErase=consent===false&&action==='withdraw'&&record===''&&revision>0&&pending;
  if(typeof pending==='boolean'&&Number.isInteger(revision)&&revision>=0&&revision<=200&&(validSave||validErase))
   link={ref,invite,browser,consent,action,revision,record,pending};
 }catch{}
 if(!link||!invitation(link.ref+'.'+link.invite)||!/^[a-f0-9]{48}$/.test(link.browser)||!['v63.1',false].includes(link.consent))link=null;
 const state=()=>!link?'off':link.consent===false?'removing':link.pending||link.revision===0?'waiting':'sent';
 function persist(){if(link)save(key,JSON.stringify(link));else clear(key);change(state())}
 function schedule(delay=0){clearTimeout(timer);timer=setTimeout(flush,delay)}
 async function flush(){
   if(!link?.pending)return;
   if(active){again=true;return}
   const payload={...link};delete payload.pending;
   active=true;change('sending');
   try{
     const response=await send('/api/score',{method:'POST',credentials:'omit',redirect:'error',keepalive:true,
       headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
     if(!link||payload.revision!==link.revision)return;
     const {state:result}=await response.json();
     if(!link||payload.revision!==link.revision)return;
     if(!response.ok||result!==(payload.action==='withdraw'?'removed':'saved'))throw Error('not saved');
     if(payload.action==='withdraw'){link=null;persist();change('removed')}
     else{link.pending=false;persist()}
   }catch{if(link)change(link.consent?'failedSend':'pendingErase')}
   finally{active=false;if(again||link&&link.revision!==payload.revision){again=false;schedule()}}
 }
 return {
   state,flush,ref:()=>link?.ref,enabled:()=>!!link?.consent,
   start(inv,consent){
    if(link||consent!==true||!inv||!invitation(inv.ref+'.'+inv.invite))return;
    const browser=Array.from(random.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
    link={ref:inv.ref,invite:inv.invite,browser,action:'save',revision:0,record:'',consent:'v63.1',pending:false};
    persist();
   },
   queue(run,delay=0){
    if(!link?.consent||run?.id!==link.ref||link.revision>=198)return;
    const code=encode(run);if(!parse(code)||code===link.record)return;
    link.record=code;link.revision++;link.pending=true;persist();
    if(delay)schedule(delay);else flush();
   },
   withdraw(){
    if(!link)return;
    clearTimeout(timer);
    if(!link.revision){link=null;persist();change('removed');return}
    link.record='';link.consent=false;link.revision++;link.pending=true;link.action='withdraw';persist();flush();
   }
 };
}
