import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const pct=(a,q)=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.ceil(q*a.length)-1]:null;};
const dist=a=>({p50:pct(a,.5),p90:pct(a,.9),p99:pct(a,.99)});
const edge=Number(process.env.A1_EDGE),long=process.env.A1_LONG==='1';
const modes=edge===480?['IMAGE','VIDEO']:['VIDEO','IMAGE'];
for(const mode of modes)test('A1 paired full-frame '+mode+' '+edge,async({page,browser})=>{
 test.setTimeout(long?300000:150000);
 const origin='http://127.0.0.1:4195',external=[],pageErrors=[],memory=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.context().on('request',req=>{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 const bytes=fs.readFileSync(process.env.HAND_FIELD_FIXTURE),dual=fs.readFileSync(process.env.A1_DUAL_FIXTURE);
 const sha=crypto.createHash('sha256').update(bytes).digest('hex'),blob=crypto.createHash('sha1').update('blob '+dual.length+'\0').update(dual).digest('hex');
 expect(sha).toBe('2aee0e3a69ba5f0d3287597e61d265f4f3ac2a44ccec198dddd2639b0c8ef7ba');
 expect(blob).toBe('104da11124db02ef466a1f4e1f2063ba5be79f84');
 expect([320,480,640]).toContain(edge);
 const cdp=await browser.newBrowserCDPSession();
 let busy=false,stopped=false;
 async function sample(){
  if(busy||stopped)return;busy=true;
  try{
   const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
   const ids=processInfo.map(p=>p.id).filter(Number.isInteger);
   const rss=ids.length?execFileSync('ps',['-o','rss=','-p',ids.join(',')],{encoding:'utf8'}).trim().split(/\s+/).map(Number).reduce((s,v)=>s+v,0):null;
   memory.push({at:Date.now(),rssKiB:rss,cpuSeconds:processInfo.reduce((s,p)=>s+p.cpuTime,0),processes:processInfo.length});
  }catch(e){memory.push({at:Date.now(),unavailable:true});}
  finally{busy=false;}
 }
 await page.goto('/tests/cv-a1/harness.html');await page.waitForFunction(()=>typeof window.runA1==='function');
 await sample();const timer=setInterval(()=>{void sample();},1000);
 let report;
 const start=Date.now();
 try{report=await page.evaluate(args=>window.runA1(args),{base64:bytes.toString('base64'),dualBase64:dual.toString('base64'),edge,mode,long});}
 finally{clearInterval(timer);await sample();stopped=true;await cdp.detach();}
 const rows=report.rows;
 const fixed=rows.filter(r=>!r.label.startsWith('long-'));
 const sceneHash=crypto.createHash('sha256').update(JSON.stringify(fixed.map(r=>[r.label,r.stamp,r.primary,r.second,r.occlusion,r.x,r.fit,r.source,r.expectedHands]))).digest('hex');
 const gaps=rows.slice(1).map((r,i)=>r.t-rows[i].t);
 const active=rows.filter(r=>r.label==='long-active');
 const m=memory.filter(r=>!r.unavailable&&Number.isFinite(r.rssKiB));
 Object.assign(report,{external,pageErrors,fixtureSHA256:sha,dualGitBlob:blob,sceneHash,wallMs:Date.now()-start,
   timings:{inference:dist(fixed.map(r=>r.inferenceMs)),bitmap:dist(fixed.map(r=>r.bitmapMs)),roundTrip:dist(fixed.map(r=>r.roundTripMs)),gap:dist(gaps),activeHz:report.activeMs?active.length/(report.activeMs/1000):null},
   memory:{scope:'CDP browser process list + Linux RSS sum (shared pages counted repeatedly); CPU time aggregate delta, process churn may bias; not device memory',samples:memory,initialKiB:m[0]?.rssKiB??null,peakKiB:m.length?Math.max(...m.map(r=>r.rssKiB)):null,cpuSecondsDelta:m.length>1?m.at(-1).cpuSeconds-m[0].cpuSeconds:null},
   scope:'Same fixed 100ms input schedule; actual worker inference, logical gesture replay and separate measured-wall-cadence analyzer. Public photo transformations, no physical camera/human accuracy. One graph per browser test, no dual-graph integration.'});
 fs.mkdirSync('cv-a1-evidence',{recursive:true});
 fs.writeFileSync('cv-a1-evidence/'+edge+'-'+mode+'.json',JSON.stringify(report,null,2));
 console.log('CV_A1 '+JSON.stringify({...report,rows:undefined,memory:{...report.memory,samples:undefined}}));
 expect(report.closed).toBe(true);expect(report.delegate).toBe('CPU');expect(report.errors).toEqual([]);expect(report.attempts).toEqual([]);expect(external).toEqual([]);expect(pageErrors).toEqual([]);
 expect(fixed.length).toBeGreaterThan(400);
 const s=label=>report.scenes.find(v=>v.label===label);
 for(const size of [.72,.40])for(const duration of [820,1000,1250])expect.soft(s('single-'+size+'-'+duration).candidate,'logical positive '+size+' '+duration).toBe(1);
 // Same original defect is preserved as a FAIL, not redefined as diagnostic PASS.
 for(const label of ['dual-visible-motion','dual-occluded-motion','dual-exit-motion','hidden-never-seen-motion','interrupted-motion']){
  expect.soft(s(label).candidate,'negative '+label).toBe(0);
  expect.soft(s(label).candidatePreview,'preview negative '+label).toBe(0);
 }
 for(const label of ['single-after-exit','single-after-loss'])expect.soft(s(label).candidate,'logical recovery '+label).toBe(1);
 for(const scene of report.scenes.filter(v=>/blank|warm|settle|long-active/.test(v.label)))expect.soft(scene.candidate,'stationary '+scene.label).toBe(0);
 expect.soft(s('genuine-cold-1').correctCount,'genuine two-hand full-fit control').toBeGreaterThanOrEqual(10);
 if(long){expect(report.activeMs).toBeGreaterThanOrEqual(65000);expect(report.idleMs).toBeGreaterThanOrEqual(65000);expect.soft(report.timings.activeHz).toBeGreaterThanOrEqual(7);}
});
