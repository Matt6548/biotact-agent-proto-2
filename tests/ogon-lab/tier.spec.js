import {test,expect} from "@playwright/test";
import {writeFile} from "node:fs/promises";
test("same scene fixed tiers, actual renderer CPU submit and frame gaps",async({page},info)=>{
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/shader|WebGLProgram/i.test(m.text())) errors.push(m.text())});
 await page.route("**/ogon-lab.html",r=>r.fulfill({contentType:"text/html",body:'<!doctype html><style>body{margin:0;background:#17151a}#scene{width:100vw;height:100vh}canvas{display:block;width:100%;height:100%}</style><div id="scene"></div>'}));
 await page.goto("/ogon-lab.html");
 await page.evaluate(async()=>{
  const {CandleRenderer}=await import("/src/render/candle-renderer.js");
  window.lab=new CandleRenderer(document.querySelector("#scene"),{active:true,interactive:false});
  const native=window.lab.renderer.render.bind(window.lab.renderer);
  window.probe=[];
  window.lab.renderer.render=(...args)=>{
   const start=performance.now();native(...args);
   window.probe.push({t:start,cpu:performance.now()-start});
   if(window.probe.length>256)window.probe.shift();
  };
 });
 const all=[];
 try {
  for(const [width,height] of [[390,589],[1094,639]]){
   await page.setViewportSize({width,height});
   for(const [index,tier] of [[1,"balanced"],[2,"low"],[3,"minimum"]]){
    await page.evaluate(index=>{
     const r=window.lab;r.reset();r.setTrackingBudget(true);
     // QA only: fixed tier ensures equal pixel/fps policy, not a runtime change.
     r.trackingBudget.index=index;r.resize();
    },index);
    await page.waitForTimeout(700);
    await page.evaluate(()=>window.probe.length=0);
    await expect.poll(()=>page.evaluate(()=>window.probe.length),{timeout:20000}).toBeGreaterThanOrEqual(24);
    const data=await page.evaluate(()=>{
     const r=window.lab, samples=window.probe.slice(0,24);
     const q=(a,p)=>a.sort((x,y)=>x-y)[Math.ceil(a.length*p)-1];
     return {...r.getRenderMetrics(),shells:r.flameShells.filter(x=>x.visible).length,
      samples:samples.length,cpuP50Ms:q(samples.map(x=>x.cpu),.5),cpuP90Ms:q(samples.map(x=>x.cpu),.9),
      frameGapP90Ms:q(samples.slice(1).map((x,i)=>x.t-samples[i].t),.9)};
    });
    expect(data.trackingBudget).toBe(tier);expect(data.cameraFov).toBe(46);
    expect(data.flameAlive).toBeGreaterThan(.95);
    expect(data.canvasWidth*data.canvasHeight).toBeLessThanOrEqual([0,300000,150000,75000][index]);
    expect(data.samples).toBe(24);
    expect(Number.isFinite(data.cpuP90Ms)).toBe(true);
    all.push({width,height,tier,...data});
    await page.locator("#scene").screenshot({path:info.outputPath(width+"-"+tier+".png")});
   }
  }
 } finally {
  await writeFile(info.outputPath("tier-metrics.json"),JSON.stringify({scope:"Same synthetic scene; CPU submission wall time, NOT GPU completion; actual render gaps include configured throttle. No camera.",all,errors},null,2));
  await page.evaluate(()=>window.lab?.dispose());
 }
 expect(errors).toEqual([]);
});
