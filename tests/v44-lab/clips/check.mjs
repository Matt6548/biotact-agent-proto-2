// Public CC BY-SA clips by Taco Fleur and Evworo (see study notes). No files or
// landmarks returned from the browser. Source PTS, not decode speed, drive replay.
import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
// Decode and reference windows adapted from #47 708defc, tests/cv-v42/motion.mjs.
import {createHash} from "node:crypto";
import {chromium} from "playwright";
import { passesClipCheck } from '../../v43-lab/clips/verdict.mjs';
import {replay} from './replay.mjs';
const origin = "http://127.0.0.1:" + Number(process.env.CLIP_PORT || 4294);
const output = process.argv[3];
assert.ok(["boxing","motion"].includes(process.argv[2]) && output);
fs.mkdirSync(output,{recursive:true});

const boxing = process.argv[2] === "boxing";
const file = boxing ? process.env.CV_BOXER : process.env.CV_MOVEMENT;
const hash = boxing ? "02d4734eebb771e83991a9e1ba942a3770524adbfc4868719ffca19da3d98520"
  : "1c8370a29c52b5b1538f03f8c63be6cdc9333dea3cbd77cc8f2af0dbe496d5b4";
assert.equal(createHash("sha256").update(fs.readFileSync(file)).digest("hex"), hash);

let decodedJpegSha256;
const ffmpegVersion = execFileSync('ffmpeg', ['-version'], {encoding:'utf8'}).split('\n')[0];
function decode() {
  // First 405 frames include two frontal sets of three arm raises plus burpees.
  const pts = JSON.parse(execFileSync("ffprobe", ["-v","error","-select_streams","v:0",
    "-show_entries","frame=best_effort_timestamp_time","-of","json",file])).frames;
  const size = boxing ? 428 : 405;
  execFileSync("ffmpeg", ["-loglevel","error","-i",file,"-an","-frames:v",String(size),
    ...(boxing ? ["-vf","scale=640:360"] : []),
    "-vsync","0","-q:v","2","-threads","1",join(dir,"%04d.jpg")]);
  const names = fs.readdirSync(dir).sort();
  assert.equal(names.length,size);
  // SHA-256 of the concatenated lowercase hex SHA-256 values, in frame order.
  decodedJpegSha256 = createHash('sha256').update(names.map(name =>
    createHash('sha256').update(fs.readFileSync(join(dir,name))).digest('hex')).join(''), 'ascii').digest('hex');
  return names.map((name,i)=>({pts:pts[i].best_effort_timestamp_time,t:Math.round(+pts[i].best_effort_timestamp_time*1000),
    data:fs.readFileSync(join(dir,name),"base64")}));
}

const clip=process.argv[2];
const diagnostic=process.env.PROBE_ONLY==="1";
const ff8=/^ffmpeg version 8\.0\.1(?:-| )/.test(ffmpegVersion);
assert.ok(ff8 || (diagnostic && /^ffmpeg version 7\.1\.6(?:-| )/.test(ffmpegVersion)),ffmpegVersion);
const reference=ff8?{
  motion:"0115d8008297fbe2a9a9f6c68eb7b4c33a195adb5adb12cb172bd895926a7fc0",
  boxing:"b51701a31b0125048500b56c29415edb39b525724a1097b963db246b3be7b52c",
}:{
  motion:"144e2f45e7e862cf6ac4b6009b4ef1beace4aab0365d25fc27d6192ba047f3f8",
  boxing:"0fd6b6105da96bdfdb9cb2914d97346fbe023dcc5fb116a09240f98691badf14",
};
const probeVersion=execFileSync("ffprobe", ["-version"], {encoding:"utf8"}).split("\n")[0];
assert.equal(probeVersion.split(" ")[2],ffmpegVersion.split(" ")[2]);
const dir = fs.mkdtempSync(join(os.tmpdir(), "clip44-"));
let frames;
try{frames=decode();}finally{fs.rmSync(dir,{recursive:true,force:true});}
assert.equal(decodedJpegSha256,reference[clip],"Decoded samples differ");
const ptsSha256=createHash("sha256").update(frames.map(f=>f.pts).join("\n")).digest("hex");
assert.equal(ptsSha256,boxing?"f09a984a133d4787d201887e32680bf6be2c1de73deb213b62bc57aeaa8360d9"
  :"d8cd9939f3031845866a854e55fead350b92eb048c13e08b934545426e82b820","Source clock differs");
const modelSha256=createHash("sha256").update(fs.readFileSync("public/models/pose_landmarker_lite.task")).digest("hex");
assert.equal(modelSha256,"59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a");
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
const rows=[];
let sentIndices;
try{
  const browserVersion=browser.version();
  if(!diagnostic)assert.equal(browserVersion,"156.0.8078.4");
  const env={clip,modelSha256,node:process.version,sourceSha256:hash,decodedJpegSha256,ptsSha256,
    ffmpegVersion,probeVersion,browserVersion,diagnostic,
    dirty:!!execFileSync("git",["status","--porcelain","--","src","tests/v44-lab/clips"],{encoding:"utf8"}).trim(),
    sha:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim()};
  console.log("CLIP44_ENV",JSON.stringify(env));
  const variants=diagnostic?["source"]:["source","product","candidate"];
  for(const sampling of variants)for(const poseClock of diagnostic?["pts"]:["pts","uniform"]){
    let errors=0;
    const page=await browser.newPage({reducedMotion:"reduce"});
    page.on("pageerror",()=>{errors++;});
    await page.route("**/*",route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      errors++;
      return route.abort();
    });
    await page.goto(origin);
    await page.waitForFunction(()=>!!window.v43&&!!window.v44);
    const result=await page.evaluate(replay,{frames,clip,sampling,poseClock});
    await page.close();
    if(sampling==="source"&&!boxing){
      const sent=result.timeline.filter(t=>t[4]!==null).map(t=>t[0]);
      if(sentIndices)assert.deepEqual(sent,sentIndices,"Source clock changed submitted indices");
      sentIndices=sent;
    }
    for(const row of result.rows){
      row.errors=errors;
      rows.push(row);
      console.log("CLIP44",JSON.stringify(row));
    }
    fs.writeFileSync(join(output,[clip,sampling,poseClock].join("-")+".json"),
      JSON.stringify({env,...result})+"\n");
  }
}finally{await browser.close();}
assert.ok(rows.every(r=>r.errors===0 && r.sent>0));
if(!diagnostic){
  const native=rows.filter(r=>r.poseClock===r.detectorClock);
  const old=clock=>native.find(r=>r.version==="v43"&&r.sampling==="source"&&r.poseClock===clock);
  if(!boxing)assert.ok(old("pts").events.some(e=>e.sourceMs===6042&&e.frameIndex===181&&e.hand==="left"),
    "Incomplete control: #50 source with PTS did not reproduce the original event");
  if(!boxing)assert.ok(rows.filter(r=>r.version==="v44").every(r=>r.strikes===0),
    "Unexpected event in motion, including clock cross-overs");
  const compared=native.filter(r=>r.version==="v44"&&["source","candidate"].includes(r.sampling));
  assert.equal(compared.length,4);
  const failed=compared.filter(r=>{
    const base=native.find(b=>b.version==="v43"&&b.sampling==="product"&&b.poseClock===r.poseClock);
    const vsProduct=passesClipCheck(r,base);
    const vsSource=passesClipCheck(r,old(r.poseClock));
    console.log("VERDICT44",JSON.stringify({clip,sampling:r.sampling,clock:r.poseClock,vsProduct,vsSource}));
    return !(vsProduct&&vsSource);
  });
  assert.equal(failed.length,0,"Unconfirmed controls: "+failed.map(r=>r.sampling+"/"+r.poseClock).join(", "));
}
