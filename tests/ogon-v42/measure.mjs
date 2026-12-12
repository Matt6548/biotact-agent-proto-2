// QA-only derivative of exact #41 tests/bosh-v41/measure.mjs; unchanged Pose/safety/cadence checks, explicit matched profile ports and tier validation.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const [mode,rateText,secondsText,order='base,candidate',loadText='0',capText='0']=process.argv.slice(2);
const rate=Number(rateText),seconds=Number(secondsText),load=Number(loadText),cap=Number(capText);
if(!['root','lite','3d'].includes(mode)||![30,60].includes(rate)||![8,65].includes(seconds)||![0,1].includes(load)||![0,480,320].includes(cap))throw Error('bad profile');
const fixture=fs.readFileSync(process.env.POSE_FIXTURE_PATH),blob=createHash('sha1').update('blob '+fixture.length+'\0').update(fixture).digest('hex');
if(blob!=='69a5241ecb9d326ba7c71573f5b4fc14b12e9ca7')throw Error('fixture mismatch');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const q=(a,p)=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.ceil(a.length*p)-1]:null};
const summary=a=>({n:a.length,p50:q(a,.5),p90:q(a,.9),p99:q(a,.99)});
const reports=[];
const profiles={off:[4270,'off',null],balanced:[4271,'balanced',300000],low:[4272,'low',150000],minimum:[4273,'minimum',75000],newbalanced:[4274,'balanced',300000],newlow:[4275,'low',150000],newminimum:[4276,'minimum',75000]};
try{
for(const version of order.split(',')){
 const profile=profiles[version];if(!profile)throw Error('unknown profile '+version);
 const origin='http://127.0.0.1:'+profile[0],ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),external=[],errors=[];
 ctx.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());return /^https?:$/.test(u.protocol)&&u.origin!==origin?r.abort():r.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+(mode==='root'?'/':'/v4/'));
 if(mode==='root')await page.locator('#target-canvas[data-renderer-kind="webgl"] canvas').waitFor({timeout:30000});
 await page.evaluate(async({data,rate,load,cap})=>{
  const img=new Image();img.src='data:image/jpeg;base64,'+data;await img.decode();
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const g=canvas.getContext('2d'),fit=Math.min(640/img.width,480/img.height);
  const qa=window.qa={phase:'warm',draws:[],callbacks:[],raf:[],results:[],opens:0,workers:0,terminated:0,attempts:[],workerErrors:[],pending:0,maxPending:0,tracks:[],loads:[],bitmaps:[],delegate:null,scoreChanges:0};
  function draw(){g.fillStyle='#222';g.fillRect(0,0,640,480);if(qa.phase!=='blank')g.drawImage(img,(640-img.width*fit)/2,(480-img.height*fit)/2,img.width*fit,img.height*fit);qa.draws.push({t:performance.now(),phase:qa.phase});}
  qa.setPhase=phase=>{qa.phase=phase;draw();};draw();
  navigator.mediaDevices.getUserMedia=async()=>{qa.opens++;const stream=canvas.captureStream(rate);qa.tracks.push(...stream.getTracks());qa.drawTimer=setInterval(draw,1000/rate);return stream;};
  const original=HTMLVideoElement.prototype.requestVideoFrameCallback;
  if(original)HTMLVideoElement.prototype.requestVideoFrameCallback=function(cb){return original.call(this,(now,meta)=>{qa.callbacks.push({t:now,phase:qa.phase,mediaTime:meta.mediaTime,presented:meta.presentedFrames,displayDelay:now-meta.expectedDisplayTime,busy:qa.pending});cb(now,meta);});};
  const cb=window.createImageBitmap.bind(window);
  window.createImageBitmap=async function(input,...args){const t=performance.now(),phase=qa.phase;const isVideo=input instanceof HTMLVideoElement;if(isVideo&&cap&&Math.max(input.videoWidth,input.videoHeight)>cap){const scale=cap/Math.max(input.videoWidth,input.videoHeight);args=[{resizeWidth:Math.round(input.videoWidth*scale),resizeHeight:Math.round(input.videoHeight*scale),resizeQuality:'medium'}];}
   const b=await cb(input,...args);if(isVideo)qa.bitmaps.push({t,phase,ms:performance.now()-t,w:b.width,h:b.height});return b;};
  const Native=window.Worker;
  window.Worker=class extends Native{
   constructor(...args){super(...args);qa.workers++;this.addEventListener('message',({data:d})=>{
    if(d.type==='ready')qa.delegate=d.delegate;
    if(d.type==='egress-blocked')qa.attempts.push(d.origin);
    if(['error','detect-error'].includes(d.type))qa.workerErrors.push(d.type);
    if(d.type==='result'){const t=performance.now(),p=this.qaFrame;qa.pending=Math.max(0,qa.pending-1);
     qa.results.push({t,phase:qa.phase,sourcePhase:p?.phase,stamp:d.timestampMs,inference:d.inferenceMs,age:t-d.timestampMs,postAge:p?t-p.post:null,detected:d.landmarks?.length===33});}
   });}
   postMessage(msg,...args){if(msg.type==='init')msg={...msg,delegate:'CPU'};if(msg.type==='frame'){qa.pending++;qa.maxPending=Math.max(qa.maxPending,qa.pending);this.qaFrame={phase:qa.bitmaps.at(-1)?.phase??qa.phase,post:performance.now()};}return super.postMessage(msg,...args);}
   terminate(){qa.terminated++;return super.terminate();}
  };
  const raf=t=>{qa.raf.push({t,phase:qa.phase});if(!qa.done)requestAnimationFrame(raf);};requestAnimationFrame(raf);
  if(load)qa.loadTimer=setInterval(()=>{const s=performance.now();while(performance.now()-s<8){}qa.loads.push(performance.now()-s);},33);
  const score=document.querySelector('#score');if(score)new MutationObserver(()=>{if(score.textContent!=='—')qa.scoreChanges++;}).observe(score,{childList:true,subtree:true,characterData:true});
 },{data:fixture.toString('base64'),rate,load,cap});
 if(mode==='3d'){await page.locator('#quality').click();await page.locator('#webgl canvas').waitFor();}
 const startSelector=mode==='root'?'#primary-action':'#camera',stopSelector=mode==='root'?'#stop-camera':'#camera';
 await page.locator(startSelector).click();await page.waitForFunction(()=>window.qa.results.length>=25,{},{timeout:60000});
 const activeStart=await page.evaluate(()=>{qa.setPhase('photo');return performance.now();});
 await page.waitForTimeout(seconds*1000);
 const activeRender=await page.evaluate(()=>document.querySelector('#target-canvas canvas')?.candleRenderStats?.()??null);
 const activeEnd=await page.evaluate(()=>{const t=performance.now();qa.setPhase('blank');return t;});
 await page.waitForTimeout(2500);
 const neutral=await page.evaluate(()=>({marker:document.querySelector('#marker')?.style.left??null,score:document.querySelector('#score')?.textContent??null}));
 const recoveryStart=await page.evaluate(()=>{qa.setPhase('recovery');return performance.now();});
 await page.waitForTimeout(3500);
 const recoveryEnd=await page.evaluate(()=>performance.now());
 await page.locator(stopSelector).click();
 const beforeStop=await page.evaluate(()=>qa.results.length);
 await page.waitForTimeout(700);
 const raw=await page.evaluate(()=>{qa.done=true;clearInterval(qa.drawTimer);clearInterval(qa.loadTimer);return {results:qa.results,callbacks:qa.callbacks,draws:qa.draws,raf:qa.raf,bitmaps:qa.bitmaps,loads:qa.loads,opens:qa.opens,workers:qa.workers,terminated:qa.terminated,maxPending:qa.maxPending,attempts:qa.attempts,workerErrors:qa.workerErrors,delegate:qa.delegate,tracksEnded:qa.tracks.every(t=>t.readyState==='ended'),scoreChanges:qa.scoreChanges,render:[...document.querySelectorAll('canvas')].find(c=>typeof c.candleRenderStats==='function')?.candleRenderStats()??null};});
 const photo=raw.results.filter(x=>x.t>=activeStart&&x.t<activeEnd),gaps=photo.slice(1).map((x,i)=>x.t-photo[i].t),eligible=photo.filter(x=>x.age<=180&&x.detected);
 const rolling=photo.map(x=>raw.results.filter(y=>y.t<=x.t&&y.t>x.t-1000).length);
 const blank=raw.results.filter(x=>x.sourcePhase==='blank'&&x.t>=activeEnd+500&&x.t<recoveryStart);
 const recovered=raw.results.filter(x=>x.sourcePhase==='recovery'&&x.detected&&x.t>=recoveryStart&&x.t<recoveryEnd);
 const capture=raw.callbacks.filter(x=>x.t>=activeStart&&x.t<activeEnd),raf=raw.raf.filter(x=>x.t>=activeStart&&x.t<activeEnd);
 const report={version,mode,rate,seconds,load,cap,fixture:blob,browser:browser.version(),delegate:raw.delegate,activeMs:activeEnd-activeStart,results:photo.length,hz:photo.length*1000/(activeEnd-activeStart),validRateWindows:rolling.filter(v=>v>=20).length,rateWindows:rolling.length,detected:photo.filter(x=>x.detected).length,eligible:eligible.length,late:photo.filter(x=>x.age>180).length,gap:summary(gaps),inference:summary(photo.map(x=>x.inference)),age:summary(photo.map(x=>x.age)),bitmap:summary(raw.bitmaps.filter(x=>x.t>=activeStart&&x.t<activeEnd).map(x=>x.ms)),callbackGap:summary(capture.slice(1).map((x,i)=>x.t-capture[i].t)),callbacks:capture.length,busyCallbacks:capture.filter(x=>x.busy).length,rafGap:summary(raf.slice(1).map((x,i)=>x.t-raf[i].t)),sourceDraws:raw.draws.filter(x=>x.t>=activeStart&&x.t<activeEnd).length,blankFrames:blank.length,blankDetected:blank.filter(x=>x.detected).length,recovered:recovered.length,recoveryMs:recovered.length?recovered[0].t-recoveryStart:null,neutral,opens:raw.opens,workers:raw.workers,terminated:raw.terminated,maxPending:raw.maxPending,tracksEnded:raw.tracksEnded,lateAfterStop:raw.results.length-beforeStop,scoreChanges:raw.scoreChanges,render:raw.render,external,attempts:raw.attempts,errors,workerErrors:raw.workerErrors,loadSamples:raw.loads.length,raw};
 report.safetyPass=report.opens===1&&report.workers===1&&report.terminated===1&&report.maxPending<=1&&report.tracksEnded&&report.lateAfterStop===0&&!external.length&&!errors.length&&!raw.attempts.length&&!raw.workerErrors.length&&report.blankFrames>0&&report.blankDetected===0&&report.recovered>0&&(mode==='root'?report.scoreChanges===0:neutral.marker==='50%');
 report.activeRender=activeRender;
 report.expectedTier=profile[1];
 report.budgetPass=mode!=='root'||(activeRender?.trackingBudget===profile[1]&&report.render?.trackingBudget==='off'&&(profile[2]===null||activeRender.canvasWidth*activeRender.canvasHeight<=profile[2]));
 report.safetyPass=report.safetyPass&&report.budgetPass&&report.activeMs>=seconds*1000;
 report.cadencePass=report.hz>=20;reports.push(report);
 fs.mkdirSync('cv-v41-evidence',{recursive:true});
 fs.writeFileSync('cv-v41-evidence/'+[mode,rate,seconds,load,cap,version].join('-')+'.json',JSON.stringify(report,null,2));
 console.log('CV_V41 '+JSON.stringify({...report,raw:undefined}));await ctx.close();
}
}finally{await browser.close();}
if(reports.some(r=>!r.safetyPass||!r.cadencePass))process.exitCode=1;
