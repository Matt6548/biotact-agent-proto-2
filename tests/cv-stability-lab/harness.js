import {HandForwardAnalyzer,inspectHandFraming} from '../../src/vision/hand-forward-analyzer.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const summary=rows=>{
 const one=rows.filter(r=>r.count===1);
 const pct=(a,q)=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.ceil(q*a.length)-1]:null;};
 const hist=(rows,key)=>rows.reduce((a,r)=>(a[r[key]??'ok']=(a[r[key]??'ok']??0)+1,a),{});
 return {n:rows.length,counts:hist(rows,'count'),one:one.length,good:rows.filter(r=>r.quality).length,
  two:rows.filter(r=>r.count===2).length,events:rows.filter(r=>r.event).length,previews:rows.filter(r=>r.preview).length,
  reasons:hist(rows,'reason'),hints:hist(rows,'hint'),
  widthNorm:pct(one.map(r=>r.width),.5),heightNorm:pct(one.map(r=>r.height),.5),
  palmWidthPx:pct(one.map(r=>r.widthPx),.5),palmHeightPx:pct(one.map(r=>r.heightPx),.5),
  inferenceP50:pct(rows.map(r=>r.inferenceMs),.5),inferenceP90:pct(rows.map(r=>r.inferenceMs),.9)};
};
window.runStability=async({fixtures,edge,quality,scales})=>{
 const worker=new Worker(new URL('../../src/vision/hand-worker.js',import.meta.url),{type:'module'});
 const attempts=[],errors=[],results=[];let pending=null,closed=false,ready=null,lastStamp=null;
 worker.onmessage=({data})=>{
  if(data.type==='egress-blocked')attempts.push({origin:data.origin,phase:data.phase});
  if(['error','detect-error'].includes(data.type))errors.push(data.type);
  if(pending&&(data.type===pending.type||['error','detect-error','egress-blocked'].includes(data.type))){
   const p=pending;pending=null;clearTimeout(p.timer);
   if(data.type===p.type)p.resolve(data);else p.reject(Error(data.type));
  }
 };
 worker.onerror=e=>{errors.push('worker-error');if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(e.message));}};
 const request=(msg,type,transfer=[])=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending=null;reject(Error('timeout '+type));},30000);
  pending={type,resolve,reject,timer};worker.postMessage(msg,transfer);
 });
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
 const ctx=canvas.getContext('2d'),analyzer=new HandForwardAnalyzer();
 let lastTimes=[];
 async function frame(image,scale,dual=false){
  if(lastStamp!==null)await wait(Math.max(0,100-(performance.now()-lastStamp)));
  ctx.fillStyle='#202020';ctx.fillRect(0,0,640,480);
  if(image){
   const fit=Math.min((dual?300:640)/image.width,480/image.height)*scale,w=image.width*fit,h=image.height*fit;
   ctx.drawImage(image,(dual?160:320)-w/2,240-h/2,w,h);
   if(dual){ctx.save();ctx.translate(480,240);ctx.scale(-1,1);ctx.drawImage(image,-w/2,-h/2,w,h);ctx.restore();}
  }
  const t=performance.now();lastStamp=t;
  const bitmap=edge===640?await createImageBitmap(canvas):await createImageBitmap(canvas,{resizeWidth:edge,resizeHeight:edge*3/4,resizeQuality:quality});
  const result=await request({type:'frame',bitmap,timestampMs:t},'result',[bitmap]);
  lastTimes.push(t);lastTimes=lastTimes.filter(v=>t-v<=1000);
  const r=analyzer.analyze({...result,fps:lastTimes.length}),f=inspectHandFraming(result.hands);
  const p=result.hands?.length===1?result.hands[0]:null;
  const dist=(u,v)=>Math.hypot((u.x-v.x)*edge,(u.y-v.y)*edge*.75);
  return {count:result.hands?.length??0,quality:r.quality.ok,reason:r.quality.reasons[0]??null,hint:f.hint,
   width:f.width??null,height:f.height??null,widthPx:p?.length===21?dist(p[5],p[17]):null,heightPx:p?.length===21?dist(p[0],p[9]):null,
   event:!!r.strike,preview:!!r.previewMotion,inferenceMs:result.inferenceMs};
 }
 async function clear(){let rows=[];for(let i=0;i<5;i++)rows.push(await frame(null,0));return summary(rows);}
 async function sample(image,scale,n,dual=false){const rows=[];for(let i=0;i<n;i++)rows.push(await frame(image,scale,dual));return summary(rows);}
 try{
  ready=await request({type:'init',delegate:'CPU'},'ready');
  for(const fixture of fixtures){
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(fixture.base64),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
   try{
    const scenes=[];
    for(const scale of scales){const blank=await clear();const row=await sample(image,scale,12);scenes.push({mode:'cold',scale,blank,...row});}
    await clear();
    for(const scale of [...scales].sort((a,b)=>b-a)){const row=await sample(image,scale,12);scenes.push({mode:'warm',scale,...row});}
    await clear();const dual=await sample(image,.70,15,true);
    const blank=await clear();
    results.push({name:fixture.name,blob:fixture.blob,width:image.width,height:image.height,scenes,dual,blank});
   }finally{image.close();}
  }
  await request({type:'dispose'},'disposed');closed=true;
  await wait(500);
 }catch(e){errors.push(String(e.message??e));}
 finally{worker.terminate();}
 return {edge,resizeQuality:quality,delegate:ready?.delegate??null,closed,attempts,errors,results};
};
