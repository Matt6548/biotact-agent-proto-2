import {test,expect} from "@playwright/test";
import {writeFile,readFile,readdir} from "node:fs/promises";
import path from "node:path";

const variant=process.env.OGON_VARIANT||"candidate";
const baselineDir=process.env.OGON_BASE_EVIDENCE;
async function locate(dir,name){
 for(const e of await readdir(dir,{withFileTypes:true})){
  const p=path.join(dir,e.name);
  if(e.isDirectory()){const found=await locate(p,name);if(found)return found;}
  else if(e.name===name)return p;
 }
 return null;
}

test("fixed-tier deterministic WebGL quality and lifecycle comparison",async({page},info)=>{
 test.setTimeout(240000);
 const report={variant,scope:"QA deterministic visual clock, matched DPR/viewport/state, actual WebGL screenshots. Not human perception, real airflow, GPU timing or camera accuracy.",rows:[],errors:[],external:[]};
 page.on("pageerror",e=>report.errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/shader|WebGLProgram/i.test(m.text()))report.errors.push(m.text())});
 page.on("request",r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!=="http://127.0.0.1:4188")report.external.push(u.origin)});
 await page.route("**/ogon-adaptive.html",r=>r.fulfill({contentType:"text/html",body:'<!doctype html><style>body{margin:0;background:#17151a}#scene{width:100vw;height:100vh}canvas{display:block;width:100%;height:100%}</style><div id="scene"></div>'}));
 await page.goto("/ogon-adaptive.html");
 await page.evaluate(async()=>{
  const {CandleRenderer}=await import("/src/render/candle-renderer.js");
  const r=window.lab=new CandleRenderer(document.querySelector("#scene"),{active:false,interactive:false});
  // Fixed step of the existing animation path, no production time or physics change.
  r.clock.getDelta=()=>.05;
  window.step=()=>{r.active=true;r.lastRenderAt=-Infinity;r.animate();cancelAnimationFrame(r.raf);r.raf=null;r.active=false};
 });
 const metrics=()=>page.evaluate(()=>{
  const r=window.lab;
  return {...r.getRenderMetrics(),visualTime:r.visualTime,smokeSeconds:4*(1-r.smokeLife),light:r.flameLight.intensity,waxEmissive:r.candle.material.emissiveIntensity,
    trayTriangles:r.tray&&r.trayRim?(r.tray.geometry.index.count+r.trayRim.geometry.index.count)/3:null};
 });
 const step=async n=>page.evaluate(n=>{for(let i=0;i<n;i++)window.step()},n);
 const snap=async(row,phase)=>{
  const name=[row.width,row.tier,phase].join("-")+".png";
  const stats=await metrics();
  const png=await page.locator("#scene").screenshot({path:info.outputPath(name)});
  const result={phase,...stats};
  if(baselineDir){
   const p=await locate(baselineDir,name);
   if(!p)throw Error("missing exact baseline screenshot "+name);
   const base=await readFile(p);
   result.pixel=await page.evaluate(async({a,b})=>{
    async function decode(s){const im=await createImageBitmap(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:"image/png"}));
     const c=document.createElement("canvas");c.width=im.width;c.height=im.height;const ctx=c.getContext("2d");ctx.drawImage(im,0,0);im.close();return {w:c.width,h:c.height,d:ctx.getImageData(0,0,c.width,c.height).data}}
    const x=await decode(a),y=await decode(b);if(x.w!==y.w||x.h!==y.h)throw Error("unequal dimensions");
    const areas={full:{n:0,sum:0,changed:0},upper:{n:0,sum:0,changed:0},lower:{n:0,sum:0,changed:0}};
    for(let j=0;j<x.h;j++)for(let i=0;i<x.w;i++){
     const k=(j*x.w+i)*4,delta=(Math.abs(x.d[k]-y.d[k])+Math.abs(x.d[k+1]-y.d[k+1])+Math.abs(x.d[k+2]-y.d[k+2]))/3;
     for(const area of [areas.full,j<x.h*.62?areas.upper:areas.lower]){area.n++;area.sum+=delta;if(delta>=8)area.changed++;}
    }
    return Object.fromEntries(Object.entries(areas).map(([key,v])=>[key,{mean:v.sum/v.n,changedFraction:v.changed/v.n}]));
   },{a:base.toString("base64"),b:png.toString("base64")});
  }
  row.phases.push(result);
 };
 try{
  for(const [width,height] of [[390,589],[1094,473]]){
   await page.setViewportSize({width,height});
   for(const [tier,index,oldTriangles,newTriangles,maxPixels] of [["balanced",1,4490,4234,300000],["low",2,4394,3882,150000],["minimum",3,4394,3754,75000]]){
    const row={width,height,tier,phases:[]};report.rows.push(row);
    await page.evaluate(index=>{const r=window.lab;r.reset();r.visualTime=0;r.setTrackingBudget(true);r.trackingBudget.index=index;r.resize()},index);
    await step(2);await snap(row,"steady");
    const steady=row.phases.at(-1);
    expect(steady.trackingBudget).toBe(tier);expect(steady.cameraFov).toBe(46);
    expect(steady.drawCalls).toBe(index===1?9:8);
    expect(steady.triangles).toBe(variant==="baseline"?oldTriangles:newTriangles);
    expect(steady.canvasWidth*steady.canvasHeight).toBeLessThanOrEqual(maxPixels);
    await page.evaluate(()=>window.lab.setState({tilt:.6,instability:.15}));await step(10);await snap(row,"right");
    expect(row.phases.at(-1).flameTilt).toBeGreaterThan(.45);
    await page.evaluate(()=>window.lab.setState({tilt:-.6,instability:.15}));await step(10);await snap(row,"left");
    expect(row.phases.at(-1).flameTilt).toBeLessThan(-.45);
    if(width===390){
     await page.evaluate(()=>window.lab.setState({tilt:.3,extinguished:true}));
     for(const seconds of [.8,1.6,2.6,3.6]){
      await page.evaluate(seconds=>{let n=0;while(4*(1-window.lab.smokeLife)+1e-9<seconds&&n++<100)window.step();if(n>=100)throw Error("smoke timer stalled")},seconds);
      await snap(row,"smoke-"+seconds.toFixed(1));
      expect(row.phases.at(-1).flameAlive).toBeLessThan(.004);
     }
     await step(10);await snap(row,"clear");
     expect(row.phases.at(-1).smokeOpacity).toBe(0);
     await page.evaluate(()=>window.lab.reset());await step(2);await snap(row,"relight");
     expect(row.phases.at(-1).flameAlive).toBeGreaterThan(.95);
     expect(row.phases.at(-1).smokeOpacity).toBe(0);
    }
   }
  }
  // Gates fixed before evidence; whole-image and local lower-stage comparison.
  if(baselineDir)for(const r of report.rows)for(const p of r.phases){
   expect(p.pixel.full.mean,r.tier+" "+p.phase+" full RGB MAE").toBeLessThanOrEqual(1);
   expect(p.pixel.upper.mean,r.tier+" "+p.phase+" non-tray upper ROI").toBeLessThanOrEqual(.25);
   expect(p.pixel.lower.mean,r.tier+" "+p.phase+" lower ROI").toBeLessThanOrEqual(4);
   expect(p.pixel.lower.changedFraction,r.tier+" "+p.phase+" lower ROI changed >=8").toBeLessThanOrEqual(.12);
  }
  expect(report.errors).toEqual([]);expect(report.external).toEqual([]);
 }finally{
  await writeFile(info.outputPath("adaptive-quality.json"),JSON.stringify(report,null,2));
  console.log("OGON_ADAPTIVE "+JSON.stringify({variant,rows:report.rows.map(r=>({width:r.width,tier:r.tier,steady:r.phases[0],maxFull:Math.max(0,...r.phases.map(p=>p.pixel?.full.mean??0)),maxUpper:Math.max(0,...r.phases.map(p=>p.pixel?.upper.mean??0)),maxLower:Math.max(0,...r.phases.map(p=>p.pixel?.lower.mean??0)),maxChanged:Math.max(0,...r.phases.map(p=>p.pixel?.lower.changedFraction??0)),phases:r.phases.map(p=>({phase:p.phase,flameAlive:p.flameAlive,smokeOpacity:p.smokeOpacity,smokeSeconds:p.smokeSeconds,light:p.light,waxEmissive:p.waxEmissive}))})),errors:report.errors,external:report.external}));
  await page.evaluate(()=>window.lab?.dispose());
 }
});
