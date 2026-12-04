import {HandForwardAnalyzer} from '../../src/vision/hand-forward-analyzer.js';
import {HandForwardAnalyzer as Baseline} from '../fixtures/hand-v35-combined-baseline.js';
import {FreePracticeEngine} from '../../src/features/free-practice.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const pulse=(u)=>u<=0||u>=1?1:Math.exp(Math.log(1.48)*(u<.42?u/.42:(1-u)/.58));
window.runA1=async({base64,dualBase64,edge,mode,long})=>{
 const image=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
 const dualImage=await createImageBitmap(new Blob([Uint8Array.from(atob(dualBase64),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
 let source=image;
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
 const ctx=canvas.getContext('2d'),worker=mode==='VIDEO'?new Worker(new URL('../../src/vision/hand-worker.js',import.meta.url),{type:'module'}):new Worker(new URL('./image-worker.js',import.meta.url),{type:'module'});
 const attempts=[],errors=[],rows=[],scenes=[];let pending=null,lastStamp=null,arrivals=[],closed=false,ready=null,logical=0,activeMs=null,idleMs=null;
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
 let base=new FreePracticeEngine({analyzer:new Baseline()}),candidate=new FreePracticeEngine({analyzer:new HandForwardAnalyzer()}),wall=new FreePracticeEngine({analyzer:new HandForwardAnalyzer()});
 const reset=()=>{base.stop();candidate.stop();wall.stop();base=new FreePracticeEngine({analyzer:new Baseline()});candidate=new FreePracticeEngine({analyzer:new HandForwardAnalyzer()});wall=new FreePracticeEngine({analyzer:new HandForwardAnalyzer()});base.start();candidate.start();wall.start();};
 const draw=(scale,x,fitWidth,occlusion=0,mirror=false)=>{
  const fit=Math.min(fitWidth/source.width,480/source.height)*scale,w=source.width*fit,h=source.height*fit;
  ctx.save();ctx.translate(x,240);
  if(mirror)ctx.scale(-1,1);
  ctx.drawImage(source,-w/2,-h/2,w,h);
  if(occlusion>0){ctx.fillStyle='#202020';ctx.fillRect(-w/2,-h/2,w*occlusion,h);}
  ctx.restore();
 };
 async function frame(label,fn,elapsed){
  if(lastStamp!==null)await wait(Math.max(0,100-(performance.now()-lastStamp)));
  const t=performance.now(),state=fn(elapsed),stamp=logical;logical+=100;
  ctx.fillStyle='#202020';ctx.fillRect(0,0,640,480);
  if(state.primary>0)draw(state.primary,state.x??320,state.fit??640);
  if(state.second>0)draw(state.second,480,300,state.occlusion??0,true);
  const bitmap=edge===640?await createImageBitmap(canvas):await createImageBitmap(canvas,{resizeWidth:edge,resizeHeight:edge*3/4,resizeQuality:'medium'});
  const bitmapMs=performance.now()-t;
  lastStamp=t;const data=await request({type:'frame',bitmap,timestampMs:stamp},'result',[bitmap]);
  const now=performance.now();arrivals.push(now);arrivals=arrivals.filter(v=>now-v<=1000);
  const input={...data,fps:10},b=base.onFrame(input),n=candidate.onFrame(input);
  const live=wall.onFrame({...data,timestampMs:t,fps:arrivals.length});
  rows.push({label,phase:state.phase??label,t,elapsed,count:data.hands?.length??0,expectedHands:state.expected??(Number(state.primary>0)+Number(state.second>0)),stamp,primary:state.primary,second:state.second??0,x:state.x??320,fit:state.fit??640,source:source===image?'thumbs-up':'genuine-two',
    occlusion:state.occlusion??0,fps:arrivals.length,inferenceMs:data.inferenceMs,bitmapMs,roundTripMs:now-t,wallEvent:!!live.strike,wallPreview:!!live.analysis.previewMotion,wallQuality:live.analysis.quality.ok,
    baseline:!!b.strike,candidate:!!n.strike,baselinePreview:!!b.analysis.previewMotion,candidatePreview:!!n.analysis.previewMotion,
    baselineQuality:b.analysis.quality.ok,candidateQuality:n.analysis.quality.ok,reason:n.analysis.quality.reasons[0]??null,
    hold:!!candidate.analyzer.ambiguityRecovery});
  base.tick(.1);candidate.tick(.1);wall.tick(.1);
 }
 async function segment(label,duration,fn){
  const first=rows.length;
  for(let elapsed=0;elapsed<duration;elapsed+=100)await frame(label,fn,elapsed);
  const a=rows.slice(first);const counts=a.reduce((m,r)=>(m[r.count]=(m[r.count]??0)+1,m),{});
  const stats={label,frames:a.length,counts,baseline:a.filter(r=>r.baseline).length,candidate:a.filter(r=>r.candidate).length,
   baselinePreview:a.filter(r=>r.baselinePreview).length,candidatePreview:a.filter(r=>r.candidatePreview).length,
   wallEvents:a.filter(r=>r.wallEvent).length,wallPreviews:a.filter(r=>r.wallPreview).length,correctCount:a.filter(r=>r.count===r.expectedHands).length,expectedTwo:a.filter(r=>r.expectedHands===2).length,hold:a.filter(r=>r.hold).length,quality:a.filter(r=>r.candidateQuality).length,oneWhileTwo:a.filter(r=>r.expectedHands===2&&r.count===1).length};
  scenes.push(stats);return stats;
 }
 const single=scale=>({primary:scale,second:0});
 const dual=(scale,second=.70,occlusion=0)=>({primary:scale,x:160,fit:300,second,occlusion});
 const blank=()=>single(0);
 try{
  ready=await request({type:'init',delegate:'CPU'},'ready');reset();
  // Warm result cadence. No artificial timestamps.
  await segment('warm',1800,()=>single(.72));
  for(const scale of [.72,.40,.25]){
   await segment('blank-before-'+scale,700,blank);reset();
   await segment('single-warm-'+scale,1300,()=>single(scale));
   for(const duration of [820,1000,1250])await segment('single-'+scale+'-'+duration,duration+900,t=>single(scale*pulse((t-200)/duration)));
  }
  await segment('blank-before-dual',900,blank);reset();
  await segment('dual-visible',1500,()=>dual(.86));
  await segment('dual-visible-motion',2200,t=>dual(.86*pulse((t-200)/1000)));
  // Same scene, one hand continues moving while the other is partly hidden.
  // Ground truth contains two drawn images even when the SDK returns one.
  await segment('dual-known',1200,()=>dual(.86));
  await segment('dual-occluded-motion',2000,t=>dual(.86*pulse((t-50)/1000),.70,.87));
  await segment('dual-reappears',1200,()=>dual(.86));
  // Immediate pulse after an observed two-hand scene and actual second exit.
  await segment('dual-exit-motion',1800,t=>dual(.86*pulse((t-50)/1000),0));
  await segment('single-settle',1400,()=>dual(.86,0));
  await segment('single-after-exit',2100,t=>dual(.86*pulse((t-200)/1000),0));
  // Never-observed second: a separate session, no previous ambiguity state.
  await segment('blank-before-hidden',900,blank);reset();
  await segment('hidden-warm',1400,()=>dual(.86,.25,.65));
  await segment('hidden-never-seen-motion',2200,t=>dual(.86*pulse((t-200)/1000),.25,.65));
  // Loss in the middle of a pulse and return during retreat.
  await segment('blank-before-loss',900,blank);reset();
  await segment('loss-warm',1400,()=>single(.72));
  await segment('interrupted-motion',1800,t=>t>=350&&t<850?blank():single(.72*pulse((t-100)/1200)));
  await segment('loss-settle',1300,()=>single(.72));
  await segment('single-after-loss',2100,t=>single(.72*pulse((t-200)/1000)));
  await segment('last-blank',700,blank);
  // Genuine two-hand photo from upstream test; blank reset then cold/warm full-frame scales.
  source=dualImage;
  for(const scale of [1,.72,.55,.45]){
    await segment('genuine-blank-'+scale,700,blank);reset();
    await segment('genuine-cold-'+scale,1200,()=>({...single(scale),expected:2}));
  }
  await segment('genuine-blank-warm',700,blank);reset();
  for(const scale of [1,.72,.55,.45])await segment('genuine-warm-'+scale,1200,()=>({...single(scale),expected:2}));
  source=image;
  if(long){
    await segment('long-blank',900,blank);reset();
    const start=performance.now();
    await segment('long-active',66000,()=>single(.72));activeMs=performance.now()-start;
    const idleStart=performance.now();await wait(65000);idleMs=performance.now()-idleStart;
  }
  await request({type:'dispose'},'disposed');closed=true;await wait(500);
 }catch(e){errors.push(String(e.message??e));}
 finally{worker.terminate();image.close();dualImage.close();base.stop();candidate.stop();wall.stop();}
 return {edge,mode,delegate:ready?.delegate,initMs:ready?.initMs,closed,attempts,errors,scenes,rows,activeMs,idleMs};
};
