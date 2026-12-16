// npm run build first. Use only the hash-locked public sources.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {build,preview} from "vite";
import {clips} from "./inputs.mjs";
import {holdout,segment} from "./holdout.mjs";
import {checkTimeline,totals} from "./summary.mjs";
import {paced} from "./paced.mjs";
import {probe} from "./probe.mjs";
import {score} from "./score.mjs";
import {visibilityStats} from "../bosh-v45-pose/visibility.mjs";
const hash=data=>createHash("sha256").update(data).digest("hex");
const [dir,out,kind="fixed"]=process.argv.slice(2);
assert.ok(["fixed","paced","holdout","sensitivity"].includes(kind));
const sources={fixed:clips,paced:clips,holdout,sensitivity:holdout.filter(x=>x.name==="Oi"||x.name==="Kizami")};
const modes={fixed:["native","mirror","crop"],paced:["paced1","paced2","paced3"],
  holdout:["native"],sensitivity:["mirror","crop"]};
const model=hash(readFileSync("public/models/pose_landmarker_lite.task"));
assert.equal(model,"59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a");
mkdirSync(out);
const outDir="test-results/pose45-human-"+kind;
const built=new Set();
await build({logLevel:"error",build:{outDir,emptyOutDir:true},plugins:[{
  name:"v45-local-probe",enforce:"pre",transform(code,id){
    if(id.endsWith("/src/features/free-practice.js")){
      built.add("main");
      return code+'\nimport {shadow} from "../../tests/v45-human/shadow.mjs"; import {armMask} from "../core/arm-visibility.js"; import {torsoFrame} from "../core/body-direction.js"; import {geometry,phaseProbe,summarize} from "../../tests/v45-human/geometry.mjs"; import {armComparison} from "../../tests/v45-human/relative.mjs"; import {audit} from "../../tests/v45-human/audit.mjs"; window.probe45={audit,armComparison,geometry,phaseProbe,summarize,shadow,PoseTracker,FreePracticeEngine,armMask,torsoFrame};';
    }
    if(id.endsWith("/src/core/strike-detector.js")){
      const anchor="if (event.detected) {";
      assert.equal(code.split(anchor).length,2);
      built.add("release");
      return code.replace(anchor,"this.lastProbe=event; "+anchor);
    }
  }
}]});
assert.equal(built.size,2);
const port={fixed:4286,paced:4287,holdout:4289,sensitivity:4290}[kind];
const server=await preview({build:{outDir},preview:{host:"127.0.0.1",port,strictPort:true}});
const origin="http://127.0.0.1:"+port;
let complete=true;
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH});
const version=cmd=>execFileSync(cmd,["-version"],{encoding:"utf8"}).split("\n")[0];
try {
  for(const clip of sources[kind]){
    const {offset,frames,windows:labels}=segment(clip);
    if(kind!=="holdout")assert.equal(frames,clip.frames);
    const file=join(dir,clip.file??"Karate,_"+clip.name+"_zuki,_prednji_plan.webm");
    assert.equal(hash(readFileSync(file)),clip.fileHash);
    const times=execFileSync("ffprobe",["-v","error","-show_entries","frame=best_effort_timestamp_time","-of","csv=p=0",file],
      {encoding:"utf8"}).trim().split("\n");
    assert.equal(times.length,clip.frames);
    times.forEach((v,i)=>assert.equal(Number(v),i/25));
    const size=640*480*3/2;
    const decoded=execFileSync("ffmpeg",["-v","error","-threads","1","-i",file,"-an","-pix_fmt","yuv420p",
      "-fps_mode","passthrough","-f","rawvideo","pipe:1"],{maxBuffer:clip.frames*size+1});
    assert.equal(decoded.length,clip.frames*size);
    assert.equal(hash(decoded),clip.i420);
    const bytes=decoded.subarray(offset*size,(offset+frames)*size);
    for(const mode of modes[kind]){
      const page=await browser.newPage({serviceWorkers:"block"});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin){errors.push("external");return route.abort();}
        if(!u.pathname.startsWith("/block/"))return route.continue();
        const i=Number(u.pathname.split("/").pop());
        return route.fulfill({body:bytes.subarray(i*size,(i+10)*size),contentType:"application/octet-stream"});
      });
      await page.goto(origin+"/?scene=light");
      await page.waitForFunction(()=>window.probe45!==undefined);
      if(kind==="paced") {
        const {rows,period,callbackSkips,deadlineMiss}=await page.evaluate(paced,{frames:clip.frames});
        assert.deepEqual(errors,[]);
        assert.ok(rows.length>0 && rows.length+callbackSkips+deadlineMiss===clip.frames);
        assert.ok(rows.every((x,i)=>x.i>=0 && (!i || x.i>rows[i-1].i)));
        await page.close();
        const active=rows.filter(x=>x.reply<period);
        const stats=visibilityStats(active);
        const p95=a=>a.sort((l,r)=>l-r)[Math.ceil(a.length*.95)-1]??null;
        const recoveryMs=[];
        let lost=null,firstReadyMs=null;
        for(const row of active){
          if(!row.ready){if(firstReadyMs!==null)lost??=row.reply; continue;}
          firstReadyMs??=row.reply;
          if(lost!==null)recoveryMs.push(row.reply-lost);
          lost=null;
        }
        const report={name:clip.name,mode,browser:browser.version(),model,i420:clip.i420,
          period,callbackSkips,deadlineMiss,tail:rows.length-active.length,
          hz:active.length*1000/period,usableHz:stats.usable*1000/period,
          p95:p95(active.map(x=>x.age)),stats,events:rows.filter(x=>x.side).map(x=>[x.i,x.side]),
          firstReadyMs,recoveryMs,openLoss:lost!==null};
        writeFileSync(join(out,clip.name+"-"+mode+".json"),JSON.stringify(report,null,2)+"\n");
        console.log("V45_PACED",JSON.stringify(report));
        if(report.usableHz<20)complete=false;
        continue;
      }
      const {rows,angles,audit}=await page.evaluate(probe,{frames,mode,labels});
      checkTimeline(rows,frames);
      assert.deepEqual(errors,[]);
      await page.close();
      const windows=score(rows,labels,mode);
      if(windows.some(w=>w.extra || !["matched","quiet"].includes(w.verdict)))complete=false;
      const comparisons={};
      for(const name of ["center","smooth","angle","directed","relative","oriented","turn"]){
        const alternatives=rows.map(x=>({...x,...x[name]}));
        // A missing head cue in D is abstention, not evidence of quiet.
        if(name==="oriented")for(const x of alternatives)if(x.cue!=="front"){
          x.ready=false;
          x.gates=[...x.gates,"head-"+x.cue];
        }
        comparisons[name]=score(alternatives,labels,mode);
      }
      const counts=Object.fromEntries(Object.entries({game:windows,B:comparisons.directed,
        C:comparisons.relative,D:comparisons.oriented,E:comparisons.turn}).map(([k,w])=>[k,totals(w)]));
      console.log("COUNTS",clip.name,mode,JSON.stringify(counts));
      for(const item of audit)console.log("AUDIT",clip.name,mode,JSON.stringify(item));
      console.log("GEOMETRY",JSON.stringify({clip:clip.name,mode,angles}));
      const cueCounts={noArm:0,unknown:0,front:0,away:0};
      for(const x of rows)cueCounts[x.cue]++;
      const compact=xs=>xs.map(x=>[x.start,x.side,x.usable,x.verdict,x.events,x.extra]);
      console.log("RELATIVE",JSON.stringify({name:clip.name,mode,cueCounts,
        B:compact(comparisons.directed),C:compact(comparisons.relative),D:compact(comparisons.oriented),E:compact(comparisons.turn)}));
      const inference=rows.map(x=>x.inference).sort((a,b)=>a-b);
      const report={name:clip.name,mode,offset,frames,summary:counts.game,browser:browser.version(),decoder:version("ffmpeg"),model,
        i420:clip.i420,inferenceP95:inference[Math.ceil(.95*rows.length)-1],stats:visibilityStats(rows),windows,comparisons};
      writeFileSync(join(out,clip.name+"-"+mode+".json"),JSON.stringify({...report,angles,cueCounts,audit},null,2)+"\n");
      console.log("V45_HUMAN",JSON.stringify({...report,comparisons:undefined,
        shadowEvents:Object.fromEntries(Object.entries(comparisons).map(([k,w])=>[k,w.flatMap(x=>x.events)]))}));
    }
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
// Keep unsuccessful observations as evidence. Do not green the result on process success.
if(!complete)process.exitCode=1;
