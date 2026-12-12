import {test,expect} from "@playwright/test";
import {writeFile} from "node:fs/promises";

test("paired actual WebGL extinction chronology and visible plume contrast",async({page},info)=>{
 test.setTimeout(120000);
 const errors=[], evidence=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("console",m=>{if(m.type()==="error"&&/shader|WebGLProgram/i.test(m.text()))errors.push(m.text())});
 await page.setViewportSize({width:390,height:589});
 await page.route("**/ogon-lifecycle.html",r=>r.fulfill({contentType:"text/html",body:'<!doctype html><style>body{margin:0;background:#17151a}#scene{width:100vw;height:100vh}canvas{display:block;width:100%;height:100%}</style><div id="scene"></div>'}));
 await page.goto("/ogon-lifecycle.html");
 await page.evaluate(async()=>{
   const {CandleRenderer}=await import("/src/render/candle-renderer.js");
   window.lab=new CandleRenderer(document.querySelector("#scene"),{active:true,interactive:false});
 });
 const target=page.locator("#scene");
 const snap=async(name)=>{
   await page.evaluate(()=>window.lab.setActive(false));
   const data=await page.evaluate(()=>{
     const r=window.lab, w=r.ember.position.clone().project(r.camera);
     return {metrics:r.getRenderMetrics(),progress:1-r.smokeLife,visualTime:r.visualTime,wick:{x:(w.x+1)*innerWidth/2,y:(1-w.y)*innerHeight/2}};
   });
   const png=await target.screenshot({path:info.outputPath(name+".png")});
   return {...data,png:png.toString("base64")};
 };
 const requireVisible=process.env.OGON_LIFECYCLE_REQUIRE_VISIBLE!=="0";
 try{
   for(const [tier,index] of [["balanced",1],["minimum",3]]){
     await page.evaluate(index=>{
       const r=window.lab;r.reset();r.setTrackingBudget(true);r.trackingBudget.index=index;r.resize();r.setActive(true);
     },index);
     const steady=await snap(tier+"-steady");
     expect(steady.metrics.flameAlive).toBeGreaterThan(.95);
     await page.evaluate(()=>{const r=window.lab;r.setState({tilt:.3,extinguished:true});r.setActive(true);});
     const phases=[];
     for(const seconds of [.8,1.6,2.6,3.6]){
       await expect.poll(()=>page.evaluate(()=>1-window.lab.smokeLife),{timeout:20000,intervals:[30,50,80]}).toBeGreaterThanOrEqual(seconds/4);
       const shot=await snap(tier+"-smoke-"+seconds.toFixed(1));
       expect(shot.metrics.flameAlive).toBeLessThan(.004);
       phases.push({seconds,...shot});
       await page.evaluate(()=>window.lab.setActive(true));
     }
     await expect.poll(()=>page.evaluate(()=>window.lab.smokeLife),{timeout:20000}).toBe(0);
     // Allow the original cooling ember to disappear too, making the clear reference stable.
     await expect.poll(()=>page.evaluate(()=>window.lab.getRenderMetrics().smokeOpacity),{timeout:10000}).toBe(0);
     const clear=await snap(tier+"-clear");
     const pixels=await page.evaluate(async({phases,clear})=>{
       async function decode(b64){
         const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
         const im=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
         const c=document.createElement("canvas");c.width=im.width;c.height=im.height;
         const ctx=c.getContext("2d");ctx.drawImage(im,0,0);im.close();
         return {w:c.width,h:c.height,d:ctx.getImageData(0,0,c.width,c.height).data};
       }
       const ref=await decode(clear.png), out=[];
       // Same camera, same dark background. Exclude wick, hot ember and wax.
       const x0=Math.max(0,Math.floor(clear.wick.x-65)),x1=Math.min(ref.w,Math.ceil(clear.wick.x+65));
       const y0=Math.max(0,Math.floor(clear.wick.y-150)),y1=Math.max(y0,Math.floor(clear.wick.y-9));
       for(const p of phases){
         const cur=await decode(p.png);let brighter8=0,maxPositive=0,sumPositive=0;
         for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
           const i=(y*ref.w+x)*4;
           const delta=(cur.d[i]+cur.d[i+1]+cur.d[i+2]-ref.d[i]-ref.d[i+1]-ref.d[i+2])/3;
           if(delta>=8)brighter8++;
           maxPositive=Math.max(maxPositive,delta);sumPositive+=Math.max(0,delta);
         }
         out.push({seconds:p.seconds,actualSmokeSeconds:p.progress*4,brighter8,maxPositive,sumPositive,roi:{x0,x1,y0,y1}});
       }
       return out;
     },{phases,clear});
     await page.evaluate(()=>{window.lab.reset();window.lab.setActive(true);});
     const relight=await snap(tier+"-relight");
     expect(relight.metrics.flameAlive).toBeGreaterThan(.95);
     expect(relight.metrics.smokeOpacity).toBe(0);
     const omit=({png,...rest})=>rest;
     evidence.push({tier,steady:omit(steady),phases:phases.map(omit),clear:omit(clear),relight:omit(relight),pixels});
     // A small diagnostic visibility floor, not a perceptual realism score.
     if(requireVisible)expect(Math.max(...pixels.map(p=>p.brighter8)),tier+" measurable visible plume pixels").toBeGreaterThanOrEqual(15);
   }
   expect(errors).toEqual([]);
 } finally {
   await writeFile(info.outputPath("smoke-chronology.json"),JSON.stringify({scope:"Actual screenshots, synthetic renderer state. Approximate visual elapsed seconds after smoke onset, not physical combustion. RGB difference in fixed ROI vs cleared scene, not human perception.",requireVisible,evidence,errors},null,2));
   await page.evaluate(()=>window.lab?.dispose());
 }
});
