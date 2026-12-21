// Run only on the repository's generated clip. No hardware camera, no pose traces.
import {chromium} from "playwright";
import {build,preview} from "vite";
import {execFileSync} from "node:child_process";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {resolve} from "node:path";
import assert from "node:assert/strict";

// Pass a built checkout and an optional single scene to interleave two versions.
const root=resolve(process.argv[2]||".");
const one=process.argv[3];
if(one)assert.ok(["rain","light"].includes(one));
const clip=resolve(root,"public/air/after-rain.webm");
const sha=file=>createHash("sha256").update(readFileSync(file)).digest("hex");
assert.equal(sha(clip),"cc776ef1e52fed39eba70b574bc63701038efde6c8816f79dae6d2397e724f6f");
const temp=mkdtempSync(resolve(tmpdir(),"air-"));
const fixture=resolve(temp,"rain.y4m");
let server;
try{
  execFileSync("ffmpeg",["-loglevel","error","-i",clip,"-an","-vf","scale=640:360:flags=lanczos,setsar=1","-pix_fmt","yuv420p","-f","yuv4mpegpipe",fixture]);
  const [bundle]=await build({configFile:false,publicDir:false,logLevel:"error",build:{
    lib:{entry:resolve(root,"src/air/body.js"),formats:["iife"],name:"AirInput"},write:false
  }});
  server=await preview({root,configFile:false,preview:{host:"127.0.0.1",port:4395,strictPort:true,headers:{
    "Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Embedder-Policy":"require-corp"
  }}});
  console.log(JSON.stringify({source:sha(fixture),model:sha(resolve(root,"dist/models/pose_landmarker_lite.task")),
    environment:process.version,duration:18,warmup:3}));
  for(const scene of one?[one]:["light","rain","rain","light","light","rain"]){
    const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined,
      args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",
        "--use-file-for-fake-video-capture="+fixture]});
    try{
      const page=await browser.newPage({viewport:{width:1366,height:625},permissions:["camera"]});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",route=>{
        const {origin}=new URL(route.request().url());
        if(origin==="http://127.0.0.1:4395")return route.continue();
        errors.push("Unexpected origin");return route.abort();
      });
      // Measure ingress separately, even while the virtual candle is out.
      await page.addInitScript({content:bundle.output[0].code+";("+install.toString()+")(AirInput.wrists)"});
      await page.goto("http://127.0.0.1:4395/air/?lang=en&scene="+scene);
      await page.waitForSelector(scene==="rain"?"#monsoon":"#light");
      await page.click("#camera");
      await page.waitForFunction(()=>window.measurementReady,null,{timeout:20000});
      const row=await page.evaluate(()=>window.measurement);
      await page.click("#camera");
      assert.deepEqual(errors,[]);
      assert(await page.evaluate(()=>window.terminated&&window.track.readyState==="ended"&&!document.querySelector("#preview video").srcObject));
      assert.equal(row.delegate,"CPU");
      assert.equal(row.size,"640x360");
      console.log(JSON.stringify({scene,chromium:browser.version(),...row}));
    }finally{await browser.close();}
  }
}finally{
  server?.httpServer.close();rmSync(temp,{recursive:true,force:true});
}

function install(wrists){
  let start=Infinity,end=Infinity,delegate;
  const latencies=[],times=[],usable=[],inference=[];
  let left=0,right=0,videoStart=0,videoEnd=0,gaps=0,last=-Infinity,longest=0;
  const q=(a,p)=>a.length?[...a].sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]:null;
  const round=n=>Number(n.toFixed(2));
  window.measurement=new Promise(done=>{
    window.Worker=class extends Worker{
      terminate(){window.terminated=true;super.terminate();}
      constructor(...args){
        super(...args);
        this.addEventListener("message",({data:f})=>{
          if(f.type==="ready")delegate=f.delegate;
          if(f.type!=="result")return;
          const now=performance.now(),video=document.querySelector("#preview video");
          if(start===Infinity){
            window.track=video.srcObject.getVideoTracks()[0];
            start=now+3000;end=start+18000;
            const count=(t,m)=>{
              if(t<start)videoStart=m.presentedFrames;
              if(t<end){videoEnd=m.presentedFrames;video.requestVideoFrameCallback(count);}
            };
            video.requestVideoFrameCallback(count);
            window.measurementReady=true;
            setTimeout(()=>{
              if(end-last>180)gaps++;
              longest=Math.max(longest,end-last);
              done({delegate,size:video.videoWidth+"x"+video.videoHeight,
                videoHz:round((videoEnd-videoStart)/18),poseHz:round(times.length/18),
                usableHz:round(usable.length/18),left,right,replies:times.length,usable:usable.length,
                below20: Array.from({length:18},(_,i)=>times.filter(t=>t>=start+i*1000&&t<start+(i+1)*1000).length).filter(hz=>hz<20).length,
                p50ms:q(latencies,.5),p95ms:q(latencies,.95),inferP95ms:q(inference,.95),
                gaps,maxGapMs:round(longest),over180:latencies.filter(x=>x>180).length});
            },21080);
            last=start;
          }
          if(now<start||now>=end)return;
          const ms=now-f.timestampMs;
          latencies.push(ms);inference.push(f.inferenceMs);times.push(now);
          const pair=ms>=0&&ms<=180?wrists(f,video.videoWidth/video.videoHeight):null;
          if(pair?.some(Boolean)){
            left+=Number(!!pair[0]);right+=Number(!!pair[1]);usable.push(now);
            if(now-last>180)gaps++;
            longest=Math.max(longest,now-last);last=now;
          }
        });
      }
    };
  });
}
