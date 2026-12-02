import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';

test('combined renderer and actual Hand model: matched resolution, small and multiple hands',async({page})=>{
 test.setTimeout(240000);
 const bytes=fs.readFileSync(process.env.HAND_FIELD_FIXTURE);
 const sha=crypto.createHash('sha256').update(bytes).digest('hex');
 expect(sha).toBe('2aee0e3a69ba5f0d3287597e61d265f4f3ac2a44ccec198dddd2639b0c8ef7ba');
 const origin='http://127.0.0.1:4191',external=[],errors=[];
 const profile=process.env.CV_RESOLUTION_PROFILE;
 const block=process.env.CV_RESOLUTION_BLOCK;
 if(!['640','480','320','render-webgl','render-fallback'].includes(profile)||!['a','b','c'].includes(block))throw Error('Explicit lab profile and block required');
 const short=profile.startsWith('render-');
 const edge=short?480:Number(profile);
 const delegate='CPU';
 const fallbackRenderer=profile==='render-fallback';
 page.on('pageerror',e=>errors.push(e.message));
 page.context().on('request',req=>{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 // Replace only the source of camera pixels, not any model, analyzer or renderer.
 // The official public still image is transformed in real wall time.
 await page.addInitScript(({base64,edge,delegate,fallbackRenderer})=>{
   const stats={opens:0,results:0,detected:0,attempts:[],workerErrors:[],samples:[],render:[],maxInFlight:0,overlaps:0,terminated:0};
   window.__fieldQA={stats,mode:'stationary',scale:.72,dual:false,pulseStart:0,pulseDuration:820};
   // QA-only timing instrumentation. No pixels or landmarks retained.
   let lastCapture=null,pending=null,lastRaf=null;
   const nativeBitmap=window.createImageBitmap.bind(window);
   window.createImageBitmap=async(source,...args)=>{
     if(!(source instanceof HTMLVideoElement))return nativeBitmap(source,...args);
     const before=performance.now();
     const {mode:phase,scale,dual}=window.__fieldQA;
     if(edge!==null){
       const scale=edge>0?Math.min(1,edge/Math.max(source.videoWidth,source.videoHeight)):1;
       args=scale<1?[{resizeWidth:Math.round(source.videoWidth*scale),resizeHeight:Math.round(source.videoHeight*scale),resizeQuality:'medium'}]:[];
     }
     const bitmap=await nativeBitmap(source,...args);
     lastCapture={bitmapMs:performance.now()-before,width:bitmap.width,height:bitmap.height,phase,scale,dual};
     return bitmap;
   };
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=fn=>raf(stamp=>{
     const begin=performance.now();
     try{return fn(stamp);}finally{
       if(stats.opens&&stats.render.length<12000)stats.render.push({callbackMs:performance.now()-begin,gapMs:lastRaf===null?null:stamp-lastRaf});
       lastRaf=stamp;
     }
   });
   if(fallbackRenderer){
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(type,...args){
       if(String(type).startsWith('webgl'))return null;
       return get.call(this,type,...args);
     };
   }
   const NativeWorker=window.Worker;
   window.Worker=class extends NativeWorker{
     postMessage(data,...args){
       if(data.type==='init')data={...data,delegate};
       if(data.type==='frame'){
         if(pending)stats.overlaps++;
         stats.maxInFlight=Math.max(stats.maxInFlight,pending?2:1);
         pending={...lastCapture,stamp:data.timestampMs,sentAt:performance.timeOrigin+performance.now()};
         const start=performance.now();
         const ret=super.postMessage(data,...args);
         pending.postMs=performance.now()-start;
         return ret;
       }
       return super.postMessage(data,...args);
     }
     terminate(){stats.terminated++;pending=null;return super.terminate();}
     set onmessage(fn){
       super.onmessage=fn?event=>{
         const data=event.data,t=performance.now(),received=performance.timeOrigin+t;
         const capture=pending;
         const begin=performance.now();
         try{fn.call(this,event);}finally{
           const handlerMs=performance.now()-begin;
           if(data.type==='result'&&Array.isArray(data.hands)){
             pending=null;stats.results++;
             if(data.hands.length===1&&data.hands[0]?.length===21)stats.detected++;
             const camera=document.querySelector('#camera-card');
             const canvas=document.querySelector('#target-canvas canvas');
             const metrics=canvas?.candleRenderStats?.();
             const numeric=n=>Number.isFinite(n)?n:null;
             if(stats.samples.length<6000)stats.samples.push({t,stamp:data.timestampMs,ms:data.inferenceMs,count:data.hands.length,
               bitmapMs:capture?.bitmapMs??null,postMs:capture?.postMs??null,width:capture?.width??null,height:capture?.height??null,
               queueMs:numeric(data.workerReceivedAt-capture?.sentAt),deliveryMs:numeric(received-data.workerFinishedAt),
               handlerMs,roundTripMs:t-data.timestampMs,delegate:data.delegateUsed??data.delegate,
               phase:capture?.phase??null,scale:capture?.scale??null,dual:capture?.dual??null,reason:camera?.dataset.trackingReason??null,budget:metrics?.trackingBudget??null,
               handBoxArea:data.hands.length===1?(()=>{const p=data.hands[0];const xs=p.map(v=>v.x),ys=p.map(v=>v.y);return (Math.max(...xs)-Math.min(...xs))*(Math.max(...ys)-Math.min(...ys));})():null,
               renderPixels:metrics?metrics.canvasWidth*metrics.canvasHeight:null,drawCalls:metrics?.drawCalls??null,triangles:metrics?.triangles??null,geometries:metrics?.geometries??null,textures:metrics?.textures??null});
           }else if(data.type==='egress-blocked')stats.attempts.push({origin:data.origin,phase:data.phase});
           else if(['error','detect-error'].includes(data.type))stats.workerErrors.push(data.type);
         }
       }:null;
     }
     get onmessage(){return super.onmessage;}
   };
   navigator.mediaDevices.getUserMedia=async()=>{
     stats.opens++;
     const image=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/jpeg'}));
     const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
     const ctx=canvas.getContext('2d');
     const stream=canvas.captureStream(30),track=stream.getVideoTracks()[0];
     const draw=()=>{
       if(track.readyState!=='live'){clearInterval(timer);image.close();return;}
       const qa=window.__fieldQA,now=performance.now();
       let scale=qa.scale;
       if(qa.mode==='motion'){
         const u=(now-qa.pulseStart)/qa.pulseDuration;
         if(u>0&&u<1)scale*=Math.exp(Math.log(1.48)*(u<.42?u/.42:(1-u)/.58));
       }
       ctx.fillStyle='#202020';ctx.fillRect(0,0,640,480);
       if(qa.mode!=='blank'){
         const fit=Math.min((qa.dual?300:640)/image.width,480/image.height)*scale;
         const w=image.width*fit,h=image.height*fit;
         ctx.drawImage(image,(qa.dual?160:320)-w/2,(480-h)/2,w,h);
         if(qa.dual){
           const secondFit=Math.min(300/image.width,480/image.height)*qa.scale;
           const sw=image.width*secondFit,sh=image.height*secondFit;
           ctx.save();ctx.translate(480,240);ctx.scale(-1,1);ctx.drawImage(image,-sw/2,-sh/2,sw,sh);ctx.restore();
         }
       }
     };
     const timer=setInterval(draw,1000/30);draw();
     return stream;
   };
 },{base64:bytes.toString('base64'),edge,delegate,fallbackRenderer});
 let report={profile,block,requestedDelegate:delegate,edgeOverride:edge,fixtureSHA256:sha,scope:'Actual worker and app with synthetic canvas camera of public transformed photo. Not human gesture accuracy, physical camera or display latency.',external,errors};
 const count=async()=>Number(await page.locator('#round-count').textContent())||0;
 const live=()=>page.locator('#camera').evaluate(v=>Boolean(v.srcObject?.getVideoTracks().some(t=>t.readyState==='live')));
 try{
   await page.goto('/');await page.bringToFront();
   await expect(page.locator('.lab')).toHaveAttribute('data-tracking-mode','hand-field');
   await expect(page.locator('#target-canvas')).toHaveAttribute('data-renderer-kind',fallbackRenderer?'fallback':'webgl');
   if(!fallbackRenderer)await expect(page.locator('#target-canvas canvas')).toHaveCount(1);
   await expect.poll(live).toBe(false);
   await page.getByRole('button',{name:'Начать упражнение'}).click();
   await expect(page.locator('#camera-status')).toContainText(/Hand model ready · (CPU|GPU)/,{timeout:30000});
   await expect.poll(()=>page.evaluate(()=>window.__fieldQA.stats.detected),{timeout:30000}).toBeGreaterThan(0);
   const initial=await count();
   const start=await page.evaluate(()=>performance.now());
   const initialResults=await page.evaluate(()=>window.__fieldQA.stats.results);
   const heapBefore=await page.evaluate(()=>performance.memory?.usedJSHeapSize??null);
   const activeTarget=short?12000:65000;
   // The old SDK attempted telemetry near 60 seconds. Do not stop the active model early.
   await page.waitForTimeout(activeTarget);
   report.activeMs=await page.evaluate(start=>performance.now()-start,start);
   report.stationaryEvents=(await count())-initial;
   report.stationaryScore=await page.locator('#score').textContent();
   report.liveAfter65s=await live();
   report.stationaryResults=(await page.evaluate(()=>window.__fieldQA.stats.results))-initialResults;
   report.stationaryHz=report.stationaryResults/(report.activeMs/1000);
   report.heapBefore=heapBefore;
   report.heapAfterActive=await page.evaluate(()=>performance.memory?.usedJSHeapSize??null);
   expect(report.activeMs).toBeGreaterThanOrEqual(activeTarget);
   expect(report.stationaryEvents).toBe(0);
   expect(report.stationaryScore).toBe('—');
   expect(report.liveAfter65s).toBe(true);
   await expect(page.locator('#camera-status')).toContainText(/Hand model ready · (CPU|GPU)/);
   // Three independently paced pulses. A missed pulse is retained in evidence.
   report.pulses=[];
   for(const duration of [820,1000,1250]){
     const before=await count();
     await page.evaluate(duration=>{const q=window.__fieldQA;q.mode='motion';q.pulseDuration=duration;q.pulseStart=performance.now()+200;},duration);
     await page.waitForTimeout(duration+1250);
     await page.evaluate(()=>{window.__fieldQA.mode='stationary';});
     const delta=(await count())-before;
     report.pulses.push({durationMs:duration,confirmed:delta,score:await page.locator('#score').textContent(),lastMotion:await page.locator('#last-strike').textContent(),flameStatus:await page.locator('#flame-state').textContent()});
     expect.soft(delta).toBeLessThanOrEqual(1);
   }
   report.confirmed=report.pulses.reduce((n,p)=>n+p.confirmed,0);
   if(report.confirmed>0){
     await expect(page.locator('#last-strike')).toContainText('Приближение кисти');
     await expect(page.locator('#score')).toHaveText(/^[0-9]+\.[0-9]+$/);
   }
   // Independent visibility stages; insert blank gaps to prevent transitions
   // being counted as gestures. Two-hand case is a mirrored composite of the
   // public photo; not real people, not two independent physical hands.
   report.coverage=[];
   if(!short){
     for(const scene of [{name:'small',scale:.40,dual:false},{name:'very-small',scale:.25,dual:false},{name:'two-hands',scale:.70,dual:true}]){
       await page.evaluate(()=>{window.__fieldQA.mode='blank';});
       await page.waitForTimeout(1400);
       const entryCount=await count();
       await page.evaluate(scene=>Object.assign(window.__fieldQA,{mode:'stationary',scale:scene.scale,dual:scene.dual}),scene);
       await page.waitForTimeout(1500);
       const before=await count();
       const first=await page.evaluate(()=>window.__fieldQA.stats.samples.length);
       await page.waitForTimeout(4000);
       const stationaryEnd=await page.evaluate(()=>window.__fieldQA.stats.samples.length);
       const stationaryEvents=(await count())-before;
       const pulses=[];
       for(const duration of [820,1000,1250]){
         const startCount=await count();
         await page.evaluate(duration=>Object.assign(window.__fieldQA,{mode:'motion',pulseDuration:duration,pulseStart:performance.now()+200}),duration);
         await page.waitForTimeout(duration+1250);
         await page.evaluate(()=>{window.__fieldQA.mode='stationary';});
         pulses.push((await count())-startCount);
       }
       const sampleEnd=await page.evaluate(()=>window.__fieldQA.stats.samples.length);
       const rows=await page.evaluate(({first,stationaryEnd,sampleEnd})=>({stationary:window.__fieldQA.stats.samples.slice(first,stationaryEnd),all:window.__fieldQA.stats.samples.slice(first,sampleEnd)}),{first,stationaryEnd,sampleEnd});
       const matching=rows.stationary.filter(x=>x.count===(scene.dual?2:1)).length;
       const area=rows.stationary.map(x=>x.handBoxArea).filter(Number.isFinite).sort((a,b)=>a-b);
       const totalSceneEvents=(await count())-entryCount;
       const item={...scene,totalSceneEvents,stationaryFrames:rows.stationary.length,matching,coverage:rows.stationary.length?matching/rows.stationary.length:0,
          medianHandBoxArea:area.length?area[Math.floor(area.length/2)]:null,stationaryEvents,pulses,
          allFrames:rows.all.length,twoHandFrames:rows.all.filter(x=>x.count===2).length,
          ambiguityRejects:rows.all.filter(x=>x.reason==='ambiguous-hands').length,
          counts:rows.all.reduce((a,x)=>(a[x.count]=(a[x.count]??0)+1,a),{})};
       report.coverage.push(item);
       expect.soft(stationaryEvents,scene.name+' stationary false events').toBe(0);
       expect.soft(rows.stationary.length,scene.name+' stationary samples').toBeGreaterThan(5);
       expect.soft(item.coverage,scene.name+' detection coverage (predeclared 80% diagnostic target)').toBeGreaterThanOrEqual(.8);
       if(scene.dual){
         expect.soft(pulses,scene.name+' false confirmations').toEqual([0,0,0]);
         expect.soft(totalSceneEvents,scene.name+' entire scene including entry/warmup').toBe(0);
         expect.soft(item.ambiguityRejects,scene.name+' actual ambiguity rejection').toBeGreaterThan(0);
       }else{
         expect.soft(pulses,scene.name+' exactly once controlled gestures').toEqual([1,1,1]);
       }
     }
   }
   const beforeBlank=await count();
   await page.evaluate(()=>{window.__fieldQA.mode='blank';});
   await expect(page.locator('#quality')).toHaveText('Нет уверенного отслеживания',{timeout:15000});
   await page.waitForTimeout(1000);
   expect(await count()).toBe(beforeBlank);
   report.lossVerified=true;
   await page.getByRole('button',{name:'Зажечь снова'}).click();
   await page.getByRole('button',{name:'Завершить'}).click();
   await expect.poll(live).toBe(false);
   const stoppedResults=await page.evaluate(()=>window.__fieldQA.stats.results);
   await page.waitForTimeout(700);
   expect(await page.evaluate(()=>window.__fieldQA.stats.results)).toBe(stoppedResults);
   report.stopped=true;
   if(!fallbackRenderer)await expect(page.locator('#target-canvas canvas')).toHaveCount(1);
   const stats=await page.evaluate(()=>window.__fieldQA.stats);
   expect(stats.opens).toBe(1);
   expect(stats.attempts).toEqual([]);
   expect(stats.workerErrors).toEqual([]);
   expect(external).toEqual([]);
   expect(errors).toEqual([]);
   expect(stats.overlaps).toBe(0);expect(stats.maxInFlight).toBe(1);expect(stats.terminated).toBe(1);
   expect.soft(report.pulses.map(p=>p.confirmed),'exactly one event per normal controlled pulse').toEqual([1,1,1]);
   expect.soft(report.stationaryHz,'actual active result rate').toBeGreaterThanOrEqual(7);
 }finally{
   const stats=await page.evaluate(()=>window.__fieldQA?.stats??null).catch(()=>null);
   report={...report,stats,external,errors};
   fs.mkdirSync('cv-resolution-evidence',{recursive:true});
   const {samples=[],render=[],...summary}=stats??{};
   const pct=(values,q)=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b);return a.length?a[Math.ceil(a.length*q)-1]:null;};
   const pair=values=>({p50:pct(values,.5),p90:pct(values,.9)});
   const normal=samples.filter(s=>s.scale===.72&&!s.dual&&s.phase!=='blank');
   const gaps=normal.slice(1).map((s,i)=>s.t-normal[i].t);
   report.normalFrames=normal.length;report.normalDetected=normal.filter(s=>s.count===1).length;
   report.observed={medianGapMs:pct(gaps,.5),p90GapMs:pct(gaps,.9),
     inference:pair(normal.map(s=>s.ms)),bitmap:pair(normal.map(s=>s.bitmapMs)),post:pair(normal.map(s=>s.postMs)),
     queue:pair(normal.map(s=>s.queueMs)),delivery:pair(normal.map(s=>s.deliveryMs)),handler:pair(normal.map(s=>s.handlerMs)),
     roundTrip:pair(normal.map(s=>s.roundTripMs)),drawCalls:pair(normal.map(s=>s.drawCalls)),triangles:pair(normal.map(s=>s.triangles)),renderCallback:pair(render.map(s=>s.callbackMs)),renderGap:pair(render.map(s=>s.gapMs)),
     detectedRatio:summary.results?summary.detected/summary.results:null,
     reasons:samples.reduce((acc,s)=>(acc[s.reason??"none"]=(acc[s.reason??"none"]??0)+1,acc),{}),
     budgets:[...new Set(samples.map(s=>s.budget))],pixels:[...new Set(samples.map(s=>s.renderPixels))],
     dimensions:[...new Set(samples.map(s=>s.width+'x'+s.height))],delegates:[...new Set(samples.map(s=>s.delegate))]};
   fs.writeFileSync('cv-resolution-evidence/'+block+'-'+profile+'.json',JSON.stringify(report,null,2));
   console.log('CV_RESOLUTION_CHAIN '+JSON.stringify({...report,stats:summary}));
 }
});
