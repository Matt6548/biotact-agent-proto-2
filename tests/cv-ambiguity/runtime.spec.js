import {test,expect} from '@playwright/test';
import fs from 'node:fs';import crypto from 'node:crypto';
test('paired real worker motion, asymmetric second hand and entry/exit',async({page})=>{
 test.setTimeout(300000);
 const origin='http://127.0.0.1:4194',external=[],pageErrors=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.context().on('request',r=>{const u=new URL(r.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',r=>{const u=new URL(r.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?r.abort():r.continue();});
 const bytes=fs.readFileSync(process.env.HAND_FIXTURE_PATH);
 expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe('2aee0e3a69ba5f0d3287597e61d265f4f3ac2a44ccec198dddd2639b0c8ef7ba');
 const edge=Number(process.env.CV_EDGE);expect([320,480,640]).toContain(edge);
 await page.goto('/tests/cv-ambiguity/harness.html');await page.waitForFunction(()=>typeof window.runAmbiguity==='function');
 const report=await page.evaluate(args=>window.runAmbiguity(args),{base64:bytes.toString('base64'),edge});
 const groups={};
 for(const r of report.rows){const g=groups[r.label]??={n:0,one:0,two:0,zero:0,old:0,next:0,oldPreview:0,nextPreview:0,fps:[],reasons:{}};g.n++;g.one+=r.count===1;g.two+=r.count===2;g.zero+=r.count===0;g.old+=r.oldEvent;g.next+=r.newEvent;g.oldPreview+=r.oldPreview;g.nextPreview+=r.newPreview;g.fps.push(r.fps);g.reasons[r.newReason??'ok']=(g.reasons[r.newReason??'ok']??0)+1;}
 for(const g of Object.values(groups)){g.fps.sort((a,b)=>a-b);g.medianFps=g.fps[Math.floor(g.fps.length/2)];delete g.fps;}
 Object.assign(report,{external,pageErrors,groups});
 fs.mkdirSync('cv-ambiguity-evidence',{recursive:true});fs.writeFileSync('cv-ambiguity-evidence/'+edge+'.json',JSON.stringify(report,null,2));
 console.log('CV_AMBIGUITY '+JSON.stringify({edge,groups,attempts:report.attempts,errors:report.errors,disposed:report.disposed,external,pageErrors}));
 expect(report.disposed).toBe(true);expect(report.attempts).toEqual([]);expect(report.errors).toEqual([]);expect(external).toEqual([]);expect(pageErrors).toEqual([]);
 expect(report.rows.length).toBeGreaterThan(100);
 for(const [label,g] of Object.entries(groups)){
  if(/^single-[\d.]+-\d+$/.test(label)){expect.soft(g.next).toBeLessThanOrEqual(1);expect.soft(g.next,'no loss against paired baseline '+label).toBeGreaterThanOrEqual(g.old);}
  else if(/^(visible|small|occluded|exit|entry|loss)-\d+$/.test(label)){expect.soft(g.next,'negative '+label).toBe(0);}
  else if(label==='recovery'){expect.soft(g.next).toBe(1);}
  else {expect.soft(g.next,'stationary/blank '+label).toBe(0);}
 }
 expect.soft(groups['visible-1000'].two).toBeGreaterThan(5);
});
