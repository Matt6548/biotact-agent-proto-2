import {test,expect} from "@playwright/test";
import {writeFile} from "node:fs/promises";

const variant=process.env.OGON_VARIANT||"candidate";
const p90=a=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.9)-1];

test("original and studio scenes: matched state, actual pixels, quality-switch regression",async({page},info)=>{
 test.setTimeout(240000);
 const report={variant,scope:"Synthetic no-camera visual test. Native layout then matched CSS box, DPR=1; rAF and CPU submission are not GPU time. Studio is lateral practice, no extinction in its public UI. Direct renderer state used only for matched 3D lifecycle.",rows:[],switches:[],errors:[],external:[]};
 page.on("pageerror",e=>report.errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/WebGLProgram|Shader Error|compile/i.test(m.text()))report.errors.push(m.text())});
 page.on("request",r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!=="http://127.0.0.1:4188")report.external.push(u.origin)});
 const hook=()=>page.evaluate(async()=>{
  const {CandleRenderer}=await import("/src/render/candle-renderer.js");
  const set=CandleRenderer.prototype.setState;
  CandleRenderer.prototype.setState=function(state){window.ogon=this;return set.call(this,state)};
 });
 const state=async()=>page.evaluate(()=>{
  const r=window.ogon;return {...r.getRenderMetrics(),targetTilt:r.state.tilt,targetInstability:r.state.instability,visualInstability:r.flameUniforms.uInstability.value,visualTime:r.visualTime,smokeSeconds:(1-r.smokeLife)*4};
 });
 const canvas=mode=>page.locator(mode==="original"?"#target-canvas canvas":"#webgl canvas");
 const host=mode=>page.locator(mode==="original"?"#target-canvas":mode==="lite"?"#sim":"#webgl");
 const shot=(mode,name)=>host(mode).screenshot({path:info.outputPath(name+".png")});
 const sample=async(mode)=>{
  const data=await page.evaluate(async mode=>{
   const r=window.ogon;
   const c=mode==="original"?document.querySelector("#target-canvas"):mode==="lite"?document.querySelector("#sim"):document.querySelector("#webgl");
   const b=c.getBoundingClientRect(),times=[],submits=[];
   const native=r&&mode!=="lite"?r.renderer.render:null;
   if(native)r.renderer.render=function(...args){const start=performance.now();try{return native.apply(this,args)}finally{submits.push({t:start,cpu:performance.now()-start})}};
   try{await new Promise((resolve,reject)=>{let id;const timer=setTimeout(()=>{cancelAnimationFrame(id);reject(new Error("frame samples timed out"))},20000);
    function next(t){times.push(t);if(times.length===31){clearTimeout(timer);resolve()}else id=requestAnimationFrame(next)}id=requestAnimationFrame(next)})}
   finally{if(native)r.renderer.render=native}
   return {cssWidth:b.width,cssHeight:b.height,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    canvasCount:document.querySelectorAll("canvas").length,sceneCanvases:c.querySelectorAll("canvas").length,
    times,submits,stats:native?r.getRenderMetrics():null,lean:mode==="lite"?getComputedStyle(document.querySelector(".flame")).transform:null,
    heap:performance.memory?.usedJSHeapSize??null};
  },mode);
  const {times,submits,...rest}=data;
  return {...rest,rafHz:30*1000/(times.at(-1)-times[0]),rafGapP90:p90(times.slice(1).map((t,i)=>t-times[i])),renderSamples:submits.length,
   cpuSubmitP90:submits.length?p90(submits.map(x=>x.cpu)):null,renderGapP90:submits.length>1?p90(submits.slice(1).map((x,i)=>x.t-submits[i].t)):null};
 };
 const direct=async s=>page.evaluate(s=>window.ogon.setState(s),s);
 const settle=async value=>{await expect.poll(async()=>(await state()).flameTilt,{timeout:12000}).toBeCloseTo(value*.82,1)};
 const slider=async value=>{await page.locator("#slider").evaluate((n,v)=>{n.value=String(v);n.dispatchEvent(new Event("input",{bubbles:true}))},value);
  await expect.poll(()=>page.locator("#marker").evaluate(n=>n.style.left)).toBe((50+value/2)+"%")};
 const geometry=(width,height)=>page.evaluate(({width,height})=>{
  const host=document.querySelector("#target-canvas")||document.querySelector(".arena");
  for(const [k,v] of Object.entries({width:width+"px",height:height+"px",minHeight:"0",maxHeight:"none",maxWidth:"none",flex:"none"}))host.style[k]=v;
 },{width,height});
 try{
  for(const [vw,vh,w,h] of [[390,844,320,420],[1366,625,600,435]]){
   await page.setViewportSize({width:vw,height:vh});
   await page.goto("/");
   await hook();
   await expect(canvas("original")).toBeVisible();
   await page.evaluate(()=>{const n=document.getElementById("controls");n.requestSubmit()});
   await expect.poll(()=>page.evaluate(()=>Boolean(window.ogon))).toBe(true);
   await page.evaluate(()=>window.ogon.reset());
   await page.waitForTimeout(300);
   const nativeOriginal=await sample("original");report.rows.push({viewport:vw,mode:"original",layout:"native",...nativeOriginal});
   expect(nativeOriginal.overflow).toBeLessThanOrEqual(1);
   await shot("original",vw+"-original-native");
   await geometry(w,h);
   await expect.poll(async()=>(await state()).canvasWidth).toBe(w);
   await expect.poll(async()=>(await state()).canvasHeight).toBe(h);
   const original=await sample("original");report.rows.push({viewport:vw,mode:"original",layout:"matched",...original});
   await shot("original",vw+"-original-steady");
   await direct({tilt:.6,instability:.15,extinguished:false});await settle(.6);
   await shot("original",vw+"-original-right");
   await direct({tilt:-.6,instability:.15});await settle(-.6);
   await shot("original",vw+"-original-left");
   if(vw===390){
    await direct({tilt:.3,extinguished:true});
    await expect.poll(async()=>(await state()).flameAlive).toBeLessThan(.004);
    await expect.poll(async()=>(await state()).smokeSeconds,{timeout:20000}).toBeGreaterThanOrEqual(1.6);
    await shot("original",vw+"-original-smoke");
    await page.evaluate(()=>window.ogon.reset());await expect.poll(async()=>(await state()).smokeOpacity).toBe(0);
    await shot("original",vw+"-original-relight");
   }
   await page.goto("/v4/");
   await expect(host("lite")).toBeVisible();
   await expect(page.locator("#webgl canvas")).toHaveCount(0);
   const nativeLite=await sample("lite");report.rows.push({viewport:vw,mode:"lite",layout:"native",...nativeLite});
   expect(nativeLite.sceneCanvases).toBe(0);expect(nativeLite.overflow).toBeLessThanOrEqual(1);
   await shot("lite",vw+"-lite-native");
   await geometry(w,h);
   const lite=await sample("lite");report.rows.push({viewport:vw,mode:"lite",layout:"matched",...lite});
   await shot("lite",vw+"-lite-steady");
   await page.locator("#demo").click();await slider(60);await shot("lite",vw+"-lite-right");
   await slider(-60);await shot("lite",vw+"-lite-left");
   await slider(60);
   await hook();
   await page.locator("#quality").click();
   await expect(canvas("studio")).toBeVisible();
   await settle(.6);
   const switched=await state();
   report.switches.push({viewport:vw,expectedInstability:.15,observed:switched.targetInstability,visual:switched.visualInstability,tilt:switched.targetTilt,status:Math.abs(switched.targetInstability-.15)<1e-8?"PASS":"FAIL"});
   // Baseline is explicitly a negative control: the real defect must be reproduced,
   // not hidden as a product PASS. Candidate must restore the same visual state.
   if(variant==="baseline")expect(switched.targetInstability).toBe(0);
   else expect(switched.targetInstability).toBeCloseTo(.15,8);
   await shot("studio",vw+"-studio-switch-right");
   await slider(0);await settle(0);
   const studio=await sample("studio");report.rows.push({viewport:vw,mode:"studio",layout:"matched",...studio});
   expect(studio.sceneCanvases).toBe(1);
   expect(studio.stats.canvasWidth).toBe(original.stats.canvasWidth);
   expect(studio.stats.canvasHeight).toBe(original.stats.canvasHeight);
   expect(studio.stats.drawCalls).toBe(original.stats.drawCalls);
   expect(studio.stats.triangles).toBe(original.stats.triangles);
   await shot("studio",vw+"-studio-steady");
   await slider(60);await settle(.6);await shot("studio",vw+"-studio-right");
   await slider(-60);await settle(-.6);await shot("studio",vw+"-studio-left");
   if(vw===390){
    // QA-only state injection into the actual shared renderer; no studio training rule changes.
    await direct({tilt:.3,extinguished:true});
    await expect.poll(async()=>(await state()).flameAlive).toBeLessThan(.004);
    await expect.poll(async()=>(await state()).smokeSeconds,{timeout:20000}).toBeGreaterThanOrEqual(1.6);
    await shot("studio",vw+"-studio-smoke");
    await page.evaluate(()=>window.ogon.reset());await expect.poll(async()=>(await state()).smokeOpacity).toBe(0);
    await shot("studio",vw+"-studio-relight");
   }
   await page.locator("#quality").click();await expect(host("lite")).toBeVisible();await expect(page.locator("#webgl canvas")).toHaveCount(0);
   await page.locator("#demo").click();
   await page.locator(".arena").evaluate(n=>n.removeAttribute("style"));
   await page.locator("#quality").click();await expect(canvas("studio")).toBeVisible();
   await page.waitForTimeout(300);
   const nativeStudio=await sample("studio");report.rows.push({viewport:vw,mode:"studio",layout:"native",...nativeStudio});
   await shot("studio",vw+"-studio-native");
   await page.locator("#quality").click();await expect(page.locator("#webgl canvas")).toHaveCount(0);
  }
  expect(report.external).toEqual([]);expect(report.errors).toEqual([]);
 }finally{
  await writeFile(info.outputPath("reality-metrics.json"),JSON.stringify(report,null,2));
  console.log("OGON_REALITY "+JSON.stringify(report));
 }
});
