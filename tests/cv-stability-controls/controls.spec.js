import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import crypto from 'node:crypto';
const fixtures=[
 ['thumbs-up','thumbs_up.jpg','9398bd782d868ed0e44393823024ff243105effe',1],
 ['pointing-up','pointing_up.jpg','f0e23880ac309df7077cb84af47278531ce341f4',1],
 ['victory','victory.jpg','b240f2ca32d6d815c02044976c99283773180fd0',1],
 ['thumbs-down','thumbs_down.jpg','8c7b7be6f99401e4f80ac36cd4799aba0812c8f4',1],
 ['real-two-hands','woman_hands.jpg','104da11124db02ef466a1f4e1f2063ba5be79f84',2],
];
test('additional full-fit controls and genuine public two-hand fixture, original failure retained',async({page})=>{
 test.setTimeout(240000);
 const origin='http://127.0.0.1:4193',external=[],pageErrors=[];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.context().on('request',req=>{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)external.push(u.origin);});
 await page.context().route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 const edge=Number(process.env.STABILITY_EDGE);expect([320,480,640]).toContain(edge);
 const data=fixtures.map(([name,file,blob,expected])=>{
  const b=fs.readFileSync(process.env.STABILITY_FIXTURES+'/'+file);
  expect(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')).toBe(blob);
  return {name,blob,expected,base64:b.toString('base64')};
 });
 await page.goto('/tests/cv-stability-lab/harness.html');await page.waitForFunction(()=>typeof window.runStability==='function');
 const report=await page.evaluate(args=>window.runStability(args),{fixtures:data,edge,quality:'medium',scales:[1,.72,.55,.45]});
 Object.assign(report,{external,pageErrors,scope:'Additional full-fit controls; same exact worker/analyzer, prior matrix not replaced. Genuine two-hand source expected 2 as verified in upstream Swift tests. Its mirrored composite can contain four and is not a two-hand coverage control.'});
 fs.mkdirSync('cv-stability-controls-evidence',{recursive:true});
 fs.writeFileSync('cv-stability-controls-evidence/'+edge+'.json',JSON.stringify(report,null,2));
 console.log('CV_STABILITY_CONTROLS '+JSON.stringify(report));
 expect(report.closed).toBe(true);expect(report.delegate).toBe('CPU');expect(report.attempts).toEqual([]);expect(report.errors).toEqual([]);expect(external).toEqual([]);expect(pageErrors).toEqual([]);
 expect(report.results.length).toBe(5);
 for(const fixture of report.results){
   const expected=fixtures.find(f=>f[0]===fixture.name)[3];
   const full=fixture.scenes.find(s=>s.mode==='cold'&&s.scale===1);
   expect.soft(full?.n).toBe(12);
   expect.soft(full?.counts[String(expected)]??0,'full-fit source control '+fixture.name).toBeGreaterThanOrEqual(10);
   for(const row of fixture.scenes){expect.soft(row.events).toBe(0);expect.soft(row.blank?.events??0).toBe(0);}
   expect.soft(fixture.blank.events).toBe(0);
   expect.soft(fixture.dual.events).toBe(0);
 }
});
