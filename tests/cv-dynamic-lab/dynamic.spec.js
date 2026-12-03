import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';
test('paired exact BOSH baseline and candidate on same real model output, dynamic ambiguity and loss',async({page})=>{
 test.setTimeout(180000);
 const origin='http://127.0.0.1:4194',external=[],pageErrors=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.context().on('request',req=>{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 const bytes=fs.readFileSync(process.env.HAND_FIELD_FIXTURE),edge=Number(process.env.DYNAMIC_EDGE);
 expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe('2aee0e3a69ba5f0d3287597e61d265f4f3ac2a44ccec198dddd2639b0c8ef7ba');
 expect([320,480,640]).toContain(edge);
 await page.goto('/tests/cv-dynamic-lab/harness.html');await page.waitForFunction(()=>typeof window.runDynamic==='function');
 const report=await page.evaluate(args=>window.runDynamic(args),{base64:bytes.toString('base64'),edge});
 Object.assign(report,{external,pageErrors,scope:'Actual local model on transformed public still image; not human or physical-camera accuracy. Paired analyzers see identical transient output; only numeric labels retained.'});
 fs.mkdirSync('cv-dynamic-evidence',{recursive:true});
 fs.writeFileSync('cv-dynamic-evidence/'+edge+'.json',JSON.stringify(report,null,2));
 console.log('CV_DYNAMIC '+JSON.stringify({...report,rows:undefined}));
 expect(report.closed).toBe(true);expect(report.delegate).toBe('CPU');expect(report.errors).toEqual([]);expect(report.attempts).toEqual([]);expect(external).toEqual([]);expect(pageErrors).toEqual([]);
 const s=label=>report.scenes.find(s=>s.label===label);
 for(const size of [.72,.40,.25])for(const duration of [820,1000,1250]){
  const scene=s('single-'+size+'-'+duration);
  expect.soft(scene.candidate).toBeLessThanOrEqual(1);
  expect.soft(scene.candidate).toBe(scene.baseline);
  // Keep the previous strict normal and small requirements. Very-small is diagnostic.
  if(size!==.25)expect.soft(scene.candidate,'positive '+scene.label).toBe(1);
 }
 expect.soft(s('dual-known').counts['2']??0,'observed ambiguity control').toBeGreaterThan(0);
 expect.soft(s('dual-occluded-motion').oneWhileTwo,'actual model missed second hand during occlusion').toBeGreaterThan(0);
 for(const label of ['dual-visible-motion','dual-occluded-motion','dual-exit-motion','hidden-never-seen-motion','interrupted-motion']){
  expect.soft(s(label).candidate,'negative '+label).toBe(0);
 }
 expect.soft(s('single-after-exit').candidate,'fresh pulse after recovery').toBe(1);
 expect.soft(s('single-after-loss').candidate,'fresh pulse after loss').toBe(1);
 for(const scene of report.scenes.filter(s=>s.label.includes('blank')||s.label.includes('warm')||s.label.includes('settle')))expect.soft(scene.candidate,'static '+scene.label).toBe(0);
});
