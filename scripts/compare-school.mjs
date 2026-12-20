// node scripts/compare-school.mjs path/to/V5.1 /tmp/school.mp4
// Both checkouts need 'npm ci'. No interpolated frames or camera input.
// Align each independent timeline to its peak wrist speed in the rig.
import {chromium} from "playwright";
import {createServer} from "vite";
import {resolve} from "node:path";
import {execFileSync,spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";

const [, ,control,output]=process.argv;
assert(control && output?.endsWith(".mp4"));
const paths=[resolve(control),resolve(".")];
const metrics=paths.map(root=>JSON.parse(execFileSync(process.execPath,["tests/kinetic52-probe.mjs",root])));
assert.equal(metrics[0].model,"V5.1");
assert.equal(metrics[1].model,"wrist");
const peaks=metrics.map(m=>m.peak["near arm end"].ms);
const servers=[];
let browser,encoder;
try {
  for(const [i,root] of paths.entries()){
    const server=await createServer({root,configFile:false,mode:"capture",logLevel:"error",
      server:{host:"127.0.0.1",port:4393+i,fs:{allow:[...paths]}}});
    servers.push(server);
    await server.listen();
  }
  browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
  const page=await browser.newPage({viewport:{width:960,height:1280}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.setContent(`<html lang="ru"><style>
    *{box-sizing:border-box}
    body{margin:0;background:#0b1019;color:#fff2d1;font:24px Arial,sans-serif}
    header,section{display:flex;align-items:center;justify-content:space-between;padding:0 35px}
    header{height:72px;font-size:25px;letter-spacing:.04em}
    time{font:26px monospace;color:#ffda91}
    section{height:64px;background:#161e2b;color:#d1dbe9}
    b{font-size:26px;color:#ffe3b4}
    iframe{width:960px;height:540px;display:block;border:0}
    </style><header>С В Е Ч А　 /　 Удар в замедлении ¼× <time></time></header>
    ${servers.map((s,i)=>`<section><b>V5.${i+1}　·　${i?"По движению кисти":"По таймеру"}</b>
      <span>До угасания от пика　${Math.round(metrics[i].peakWristToExtinctionMs)} мс</span></section>
      <iframe src="${s.resolvedUrls.local[0]}legend/?lang=ru"></iframe>`).join("")}</html>`);
  const stages=page.frames().filter(f=>f!==page.mainFrame());
  assert.equal(stages.length,2);
  for(const stage of stages){
    await stage.waitForFunction(()=>typeof window.seekFilm==="function");
    await stage.addStyleTag({content:"#film{height:100vh}#caption,#brand,#time,#controls,#view{display:none!important}"});
    await stage.waitForSelector('#film[data-stage="3d"]');
  }
  encoder=spawn("ffmpeg",["-nostdin","-loglevel","error","-y","-f","image2pipe","-framerate","30",
    "-c:v","mjpeg","-i","-","-threads","2","-c:v","libx264","-crf","16","-pix_fmt","yuv420p",
    "-movflags","+faststart",output],{stdio:["pipe","inherit","inherit"]});
  const done=once(encoder,"close");
  for(let i=-48;i<120;i++){
    // 120 new samples/s of film time played back at 30 fps.
    const ms=i*1000/120;
    await Promise.all(stages.map((f,k)=>f.evaluate(t=>window.seekFilm(t),(peaks[k]+ms)/1000)));
    await page.evaluate(dt=>{
      document.querySelector("time").textContent="Пик кисти "+(dt<0?"−":"+")+Math.abs(Math.round(dt))+" мс";
    },ms);
    const frame=await page.screenshot({type:"jpeg",quality:95});
    if(!encoder.stdin.write(frame))await once(encoder.stdin,"drain");
    assert.deepEqual(errors,[]);
    if(i%24===0)console.log(i);
  }
  encoder.stdin.end();
  assert.equal((await done)[0],0);
  for(const f of stages)assert.equal(await f.locator("#film").getAttribute("data-stage"),"3d");
} finally {
  if(encoder?.exitCode===null)encoder.kill();
  await browser?.close();
  await Promise.all(servers.map(s=>s.close()));
}
