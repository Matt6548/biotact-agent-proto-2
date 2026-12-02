import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';
const root=process.env.STABILITY_FIXTURES;
const fixtures=[
 ['thumbs-up','thumbs_up.jpg','9398bd782d868ed0e44393823024ff243105effe'],
 ['pointing-up','pointing_up.jpg','f0e23880ac309df7077cb84af47278531ce341f4'],
 ['victory','victory.jpg','b240f2ca32d6d815c02044976c99283773180fd0'],
 ['thumbs-down','thumbs_down.jpg','8c7b7be6f99401e4f80ac36cd4799aba0812c8f4'],
];
test('actual local worker: size-dependent detection versus geometry, no threshold change',async({page})=>{
 test.setTimeout(300000);
 const origin='http://127.0.0.1:4193',external=[],pageErrors=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.context().on('request',req=>{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 const edge=Number(process.env.STABILITY_EDGE),quality=process.env.STABILITY_QUALITY||'medium';
 expect([320,480,640]).toContain(edge);expect(['medium','high']).toContain(quality);
 const data=fixtures.map(([name,file,blob])=>{
  const b=fs.readFileSync(root+'/'+file);
  expect(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')).toBe(blob);
  return {name,blob,base64:b.toString('base64')};
 });
 await page.goto('/tests/cv-stability-lab/harness.html');await page.waitForFunction(()=>typeof window.runStability==='function');
 const scales=[.25,.40,.30,.72,.35,.20];
 const report=await page.evaluate(args=>window.runStability(args),{fixtures:data,edge,quality,scales});
 Object.assign(report,{external,pageErrors,scope:'Public still images; cold blank-reset and warm descent; isolated worker, actual timestamps, no field gesture or display latency claim.'});
 fs.mkdirSync('cv-stability-evidence',{recursive:true});
 fs.writeFileSync('cv-stability-evidence/'+edge+'-'+quality+'.json',JSON.stringify(report,null,2));
 console.log('CV_STABILITY '+JSON.stringify(report));
 expect(report.delegate).toBe('CPU');expect(report.closed).toBe(true);expect(report.attempts).toEqual([]);expect(report.errors).toEqual([]);expect(external).toEqual([]);expect(pageErrors).toEqual([]);
 expect(report.results.length).toBe(4);
 for(const fixture of report.results){
  expect(fixture.scenes.length).toBe(scales.length*2);
  for(const row of fixture.scenes){expect.soft(row.n).toBe(12);expect.soft(row.events).toBe(0);expect.soft(row.blank?.events??0).toBe(0);}
  expect.soft(fixture.blank.events).toBe(0);expect.soft(fixture.dual.events).toBe(0);
  expect.soft(fixture.dual.two,'actual two-hand coverage for '+fixture.name).toBeGreaterThanOrEqual(12);
 }
});
