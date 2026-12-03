import {HandForwardAnalyzer as Candidate} from '../../src/vision/hand-forward-analyzer.js';
import {HandForwardAnalyzer as Baseline} from '../fixtures/hand-v35-combined-baseline.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
window.runAmbiguity=async({base64,edge})=>{
 const image=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
 const ctx=canvas.getContext('2d'),worker=new Worker(new URL('../../src/vision/hand-worker.js',import.meta.url),{type:'module'});
 let pending=null,last=null,arrivals=[],disposed=false;
 const attempts=[],errors=[],rows=[];
 worker.onmessage=({data})=>{
  if(data.type==='egress-blocked')attempts.push({origin:data.origin,phase:data.phase});
  if(['error','detect-error','egress-blocked'].includes(data.type)){errors.push(data.type);if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(data.type));}return;}
  if(pending&&pending.type===data.type){const p=pending;pending=null;clearTimeout(p.timer);p.resolve(data);}
 };
 worker.onerror=e=>{errors.push('worker-error');if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(e.message));}};
 const request=(message,type,transfer=[])=>new Promise((resolve,reject)=>{pending={type,resolve,reject,timer:setTimeout(()=>{pending=null;reject(Error('timeout '+type));},30000)};worker.postMessage(message,transfer);});
 const old=new Baseline({mirrorX:false}),next=new Candidate({mirrorX:false});
 const draw=(scale,x,mirror=false,occlude=0)=>{
  const fit=Math.min(300/image.width,480/image.height)*scale,w=image.width*fit,h=image.height*fit;
  ctx.save();ctx.translate(x,240);if(mirror)ctx.scale(-1,1);ctx.drawImage(image,-w/2,-h/2,w,h);
  if(occlude){ctx.fillStyle='#202020';ctx.fillRect(w/2-w*occlude,-h/2,w*occlude,h);}
  ctx.restore();
 };
 async function frame(label,scene){
  if(last!==null)await wait(Math.max(0,100-(performance.now()-last)));
  const t=performance.now();last=t;
  const {first,second,occlude=0}=scene(t);
  ctx.fillStyle='#202020';ctx.fillRect(0,0,640,480);
  if(first)draw(first,160);if(second)draw(second,480,true,occlude);
  const bitmap=edge===640?await createImageBitmap(canvas):await createImageBitmap(canvas,{resizeWidth:edge,resizeHeight:edge*3/4,resizeQuality:'medium'});
  const data=await request({type:'frame',bitmap,timestampMs:t},'result',[bitmap]);
  const now=performance.now();arrivals.push(now);arrivals=arrivals.filter(v=>now-v<=1000);
  const input={...data,fps:arrivals.length},a=old.analyze(input),b=next.analyze(input);
  rows.push({label,t,first,second,occlude,count:data.hands.length,fps:arrivals.length,inferenceMs:data.inferenceMs,
    oldEvent:!!a.strike,newEvent:!!b.strike,oldPreview:!!a.previewMotion,newPreview:!!b.previewMotion,oldReason:a.quality.reasons[0]??null,newReason:b.quality.reasons[0]??null});
 }
 async function segment(label,ms,scene){const start=performance.now();while(performance.now()-start<ms)await frame(label,t=>scene(t-start));}
 const pulse=(t,d=1000)=>{const u=t/d;return u<=0||u>=1?1:Math.exp(Math.log(1.55)*(u<.42?u/.42:(1-u)/.58));};
 async function blank(){await segment('blank',1400,()=>({first:0,second:0}));}
 try{
  await request({type:'init',delegate:'CPU'},'ready');
  for(const size of [.65,.85,1.05]){
   await blank();await segment('single-warm-'+size,1500,()=>({first:size,second:0}));
   for(const d of [820,1000,1250])await segment('single-'+size+'-'+d,d+1200,t=>({first:size*pulse(t,d),second:0}));
  }
  for(const variant of ['visible','small','occluded','exit','entry','loss']){
   await blank();
   await segment(variant+'-warm',1500,()=>({first:1.05,second:variant==='entry'||variant==='loss'?0:1.05}));
   for(const d of [820,1000,1250]){
    // Re-establish scene before each independent pulse, including observed ambiguity.
    await segment(variant+'-reset',1300,()=>({first:1.05,second:variant==='entry'||variant==='loss'?0:1.05}));
    await segment(variant+'-'+d,d+1200,t=>{
     const moving=t<d,first=1.05*pulse(t,d);
     if(variant==='visible')return {first,second:1.05};
     if(variant==='small')return {first,second:.45};
     if(variant==='occluded')return {first,second:1.05,occlude:.65};
     if(variant==='exit')return {first,second:moving?0:1.05};
     if(variant==='entry')return {first,second:t>=d*.30?1.05:0};
     return {first:t>=d*.30&&t<d*.65?0:first,second:0};
    });
   }
  }
  await blank();await segment('recovery-warm',1600,()=>({first:1.05,second:0}));
  await segment('recovery',2300,t=>({first:1.05*pulse(t,1000),second:0}));
  await request({type:'dispose'},'disposed');disposed=true;await wait(500);
 }catch(e){errors.push(String(e.message??e));}
 finally{worker.terminate();image.close();}
 return {edge,rows,attempts,errors,disposed};
};
