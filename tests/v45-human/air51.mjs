// From the project root, with the licensed #56 inputs and #69 source checkout:
// node tests/v45-human/air51.mjs /path/to/clips /path/to/base /tmp/air51.json
// Paired sparse replay. One local Pose worker feeds both versions synchronously.
// The source timestamps are real. Sampling, delivery and display clocks are modelled.
// Observational only. Neither wrist response nor process exit implies a sports pass.
// "cues" counts accepted loads over .02 by source PTS. Their arrival may fall
// after the label. "lean" is actual oscillator tilt > .05 in the window and
// can be a residual from an earlier load. "same"/"opposite" can both occur.
// "sufficient" uses lit, eligible wrist(s) for 80% of the sparse observations
// and no gap > 180 ms. This is not the 20 Hz studio acceptance criterion.
// The separate framing diagnostic below uses the same static crop as #56.
// Source credit and licence: Sdcsabac, CC BY-SA 4.0, see docs/v45/README.md.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {build,preview,normalizePath} from "vite";
import {clips} from "./inputs.mjs";

// Only aggregate metrics leave the page. No frame, pose or trajectory exports.
async function trial({clip,hz,mode}) {
  const {PoseTracker,versions,smallInFrame}=window.tools51;
  const offset=1000, size=640*480*3/2;
  function simulation([AirFlow,wrists,Wick]) {
    const flow=new AirFlow(), wick=new Wick();
    const windows=clip.windows.map(([start,end,label])=>({
      start,end,label,arm:["L","R"].indexOf(label),samples:0,usable:0,gap:0,
      last:start*40,cues:0,early:0,same:0,opposite:0,outs:0,
      firstArrivalMs:null,firstSameArrivalMs:null,lean:false
    }));
    const at=i=>windows.find(w=>i>=w.start && i<=w.end);
    let tick=0;
    function advance(until) {
      // main.js skips draws less than 32 ms apart. 60 Hz display -> 30 Hz draw.
      while(offset+tick*1000/30<=until) {
        const t=offset+tick*1000/30;
        if(wick.outAt!==null && t-wick.outAt>=3000){flow.reset();wick.reset(t);}
        const state=wick.draw(t);
        const w=at(Math.floor(tick*25/30));
        if(w && !state.extinguished && Math.abs(state.tilt)>.05)w.lean=true;
        tick++;
      }
    }
    return {
      observe(frame,i) {
        const now=frame.timestampMs+25, w=at(i);
        advance(now);
        w.samples++;
        if(wick.outAt!==null)return;
        const points=wrists(frame,4/3);
        if(w.arm>=0 ? points?.[w.arm] : points?.every(Boolean)) {
          w.gap=Math.max(w.gap,i*40-w.last);
          w.last=i*40;
          w.usable++;
        }
        flow.sample(frame,now,4/3,"middle");
        const gust=flow.latest, flight=wick.send(gust,now,"middle");
        if(flight===undefined || gust.flow<=.02)return;
        // Recover the emitting arm from the winning segment, not flame direction.
        const segments=flow.segments;
        let arm=segments.findIndex(s=>s?.visible && s.flow===gust.flow &&
          s.out===gust.out && s.direction===gust.direction);
        if(arm<0) {
          w.early++;
          for(const [index,s] of segments.entries())
            if(s?.preview && (arm<0 || s.flow>segments[arm].flow))arm=index;
        }
        if(arm<0)throw Error("unattributed cue");
        w.cues++;
        w.outs+=Number(gust.out);
        const delay=(i-w.start)*40+25+flight;
        w.firstArrivalMs??=delay;
        if(w.arm===arm){w.same++;w.firstSameArrivalMs??=delay;}
        else if(w.arm>=0)w.opposite++;
      },
      finish() {
        advance(offset+clip.frames*40);
        return windows.map(({last,arm,...w})=>{
          w.gap=Math.max(w.gap,(w.end+1)*40-last);
          w.sufficient=w.samples>0 && w.usable*5>=w.samples*4 && w.gap<=180;
          return w;
        });
      }
    };
  }
  const sims=versions.map(simulation);
  const canvas=document.createElement("canvas");
  canvas.width=640; canvas.height=480;
  const g=canvas.getContext("2d",{willReadFrequently:true});
  const worker=new PoseTracker({}).workerFactory();
  function exchange(msg,transfer=[]) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Pose timeout")),30000);
      worker.onmessage=({data})=>{
        clearTimeout(timer);
        if(data.type==="ready" || data.type==="result")resolve(data);
        else reject(Error(data.error||data.type));
      };
      worker.onerror=()=>reject(Error("worker failed"));
      worker.postMessage(msg,transfer);
    });
  }
  const ms=[];
  // First failing image-space gate in the /air/ path. Distinguish a small
  // shoulder reference from missing Pose, even if both yield no output.
  const gates={noPose:0,shoulders:0,narrow:0,roll:0,basis:0,noWrist:0,oneWrist:0,bothWrists:0};
  function diagnose(frame) {
    const pose=frame.landmarks;
    const small=smallInFrame(frame,4/3);
    const seen=p=>p?.visibility>=.65 && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
    const expected=!!(seen(pose?.[11]) && seen(pose?.[12]) &&
      Math.hypot(pose[11].x-pose[12].x,(pose[11].y-pose[12].y)*.75)<.08);
    if(small!==expected)throw Error("framing advice mismatch");
    if(!pose)return gates.noPose++;
    const a=pose[11],b=pose[12];
    if(!seen(a) || !seen(b))return gates.shoulders++;
    const width=Math.hypot(a.x-b.x,(a.y-b.y)*.75);
    if(small)return gates.narrow++;
    if(Math.abs(b.x-a.x)<.8*width)return gates.roll++;
    const points=versions[1][1](frame,4/3);
    if(!points)return gates.basis++;
    gates[["noWrist","oneWrist","bothWrists"][points.filter(Boolean).length]]++;
  }
  try {
    const ready=await exchange({type:"init",delegate:"CPU"});
    if(ready.delegate!=="CPU")throw Error("CPU required");
    let previous,chunk;
    for(let k=0;;k++) {
      const i=Math.round(k*25/hz);
      if(i>=clip.frames)break;
      const block=i-i%10;
      if(previous!==block) {
        chunk=new Uint8Array(await (await fetch("/block/"+block)).arrayBuffer());
        previous=block;
      }
      const source=new VideoFrame(chunk.subarray(i%10*size,(i%10+1)*size),{
        format:"I420",codedWidth:640,codedHeight:480,timestamp:i*40000});
      if(mode==="crop")g.drawImage(source,48,60,384,288,0,0,640,480);
      else g.drawImage(source,0,0);
      source.close();
      const bitmap=await createImageBitmap(canvas),timestampMs=offset+i*40;
      const frame=await exchange({type:"frame",bitmap,timestampMs},[bitmap]);
      if(frame.timestampMs!==timestampMs || !Number.isFinite(frame.inferenceMs))throw Error("bad reply");
      ms.push(frame.inferenceMs);
      diagnose(frame);
      for(const sim of sims)sim.observe(frame,i);
    }
    ms.sort((a,b)=>a-b);
    return {name:clip.name,hz,mode,gates,i420:clip.i420,samples:ms.length,
      inferenceP95:ms[Math.ceil(.95*ms.length)-1],base:sims[0].finish(),candidate:sims[1].finish()};
  } finally {
    worker.terminate();
  }
}

const [dir,base,out]=process.argv.slice(2);
assert.ok(dir && base && out,"expected clips directory, #69 checkout and output JSON path");
const hash=data=>createHash("sha256").update(data).digest("hex");
const model=hash(readFileSync("public/models/pose_landmarker_lite.task"));
assert.equal(model,"59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a");
const paths=["core/body-direction","air/flow","air/body","air/wick"];
const modules=root=>paths.map(p=>normalizePath(resolve(root,"src",p+".js")));
const baseline=modules(base),candidate=modules(".");
assert.deepEqual(baseline.map(p=>hash(readFileSync(p))),[
  "509530ae5707819373b5dc9f40042eeea1c79a175953fd4368a55bd7062bb48e",
  "ef3429b491347ab4b37ee1ad9466d020c4469f756e61b993904f408bb822df44",
  "be2a7befb9fc178b999409708ce004a5208633a2ffdf1239d3bc2ff5ef52dd25",
  "53daea7419e41c933090fad2261212c09b85f708d3c20fd349cefa0d07c67d7a"]);
const imports=[baseline,candidate].map((files,i)=>["AirFlow","wrists","Wick"].map((name,j)=>
  'import {'+name+' as '+name+i+'} from '+JSON.stringify(files[j+1])+';').join("\n")).join("\n");
const outDir=mkdtempSync(join(tmpdir(),"air51-"));
const port=4251,origin="http://127.0.0.1:"+port;
let browser,server;
try {
  await build({configFile:false,logLevel:"error",worker:{format:"es"},
    build:{outDir,emptyOutDir:true,rollupOptions:{input:"virtual:air51",output:{entryFileNames:"trial.js"}}},
    plugins:[{name:"air51",
      resolveId(id){if(id==="virtual:air51")return "\0air51";},
      load(id){if(id==="\0air51")return imports+
        'import {PoseTracker} from "/src/vision/pose-tracker.js";'+
        'import {smallInFrame} from "/src/air/body.js";'+
        'window.tools51={PoseTracker,smallInFrame,versions:[[AirFlow0,wrists0,Wick0],[AirFlow1,wrists1,Wick1]]};';}
    }]});
  writeFileSync(join(outDir,"index.html"),'<script type="module" src="/trial.js"></script>');
  server=await preview({build:{outDir},preview:{host:"127.0.0.1",port,strictPort:true}});
  browser=await chromium.launch();
  const report={browser:browser.version(),decoder:execFileSync("ffmpeg",["-version"],{encoding:"utf8"}).split("\n")[0],
    model,delegate:"CPU",baseSHA:"33437f3d496d7d6e31e750ff5d7d59d3617780c9",
    candidateFiles:Object.fromEntries(paths.map((p,i)=>[p,hash(readFileSync(candidate[i]))])),
    simulatedDeliveryMs:25,simulatedDrawHz:30,distance:"middle",trials:[]};
  for(const clip of clips){
    const file=join(dir,"Karate,_"+clip.name+"_zuki,_prednji_plan.webm");
    assert.equal(hash(readFileSync(file)),clip.fileHash);
    const times=execFileSync("ffprobe",["-v","error","-show_entries","frame=best_effort_timestamp_time","-of","csv=p=0",file],
      {encoding:"utf8"}).trim().split("\n");
    assert.equal(times.length,clip.frames);
    times.forEach((v,i)=>assert.equal(Number(v),i/25));
    const bytes=execFileSync("ffmpeg",["-v","error","-threads","1","-i",file,"-an","-pix_fmt","yuv420p",
      "-fps_mode","passthrough","-f","rawvideo","pipe:1"],{maxBuffer:100e6});
    assert.equal(hash(bytes),clip.i420);
    for(const mode of ["native","crop"])for(const hz of [10,11]){
      const page=await browser.newPage({serviceWorkers:"block"});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin){errors.push("external");return route.abort();}
        if(!u.pathname.startsWith("/block/"))return route.continue();
        const i=Number(u.pathname.split("/").pop()), size=640*480*3/2;
        return route.fulfill({body:bytes.subarray(i*size,(i+10)*size),contentType:"application/octet-stream"});
      });
      await page.goto(origin);
      await page.waitForFunction(()=>window.tools51!==undefined);
      const result=await page.evaluate(trial,{clip,hz,mode});
      assert.deepEqual(errors,[]);
      await page.close();
      report.trials.push(result);
      console.log(clip.name,mode,hz,result.samples,result.inferenceP95,JSON.stringify(result.gates));
    }
  }
  writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
} finally {
  await browser?.close();
  server?.httpServer.close();
  rmSync(outDir,{recursive:true,force:true});
}
