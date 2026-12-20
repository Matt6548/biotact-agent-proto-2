// Render from the offline player. The second pass uses the same clock at 1/4 speed.
// node scripts/capture-still.mjs path/to/portable.html path/to/output.mp4
import {chromium} from "playwright";
import {writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {score,rate} from "../src/still/score.js";
import {duration} from "../src/still/rig.js";

const [input,output]=process.argv.slice(2);
assert(input?.endsWith(".html")&&output?.endsWith(".mp4"));
const fps=60,total=duration+7;
const temp=mkdtempSync(join(tmpdir(),"poise-"));
const samples=score(),track=new Float32Array(total*rate);
track.set(samples);
for(let i=0;i<7*rate;i++){
  const j=5.49*rate+i/4,k=Math.floor(j);
  track[duration*rate+i]=.78*(samples[k]+(samples[k+1]-samples[k])*(j-k))*Math.min(1,i/4000,(7*rate-1-i)/7000);
}
const sound=join(temp,"sound.raw");
writeFileSync(sound,Buffer.from(track.buffer));
let browser,encoder;
try{
  browser=await chromium.launch();
  const page=await browser.newPage({offline:true,reducedMotion:"reduce",viewport:{width:1280,height:720}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(pathToFileURL(input).href);
  await page.waitForSelector("body[data-ready=yes]");
  // Reduced motion starts in wide view. Switch to film before seeking.
  await page.evaluate(()=>{for(let i=0;i<2;i++)document.querySelector("#view").click();});
  encoder=spawn("ffmpeg",["-nostdin","-loglevel","error","-y","-f","image2pipe","-framerate",String(fps),
    "-c:v","mjpeg","-i","-","-f","f32le","-ar",String(rate),"-ac","1","-i",sound,
    "-threads","4","-c:v","libx264","-preset","fast","-crf","16","-pix_fmt","yuv420p",
    "-c:a","aac","-b:a","96k","-movflags","+faststart","-t",String(total),output],{stdio:["pipe","inherit","inherit"]});
  const finished=once(encoder,"close");
  for(let i=0;i<fps*total;i++){
    const data=await page.evaluate(({time,review,first})=>{
      if(first)for(let n=0;n<2;n++)document.querySelector("#view").click();
      const range=document.querySelector("#time"),canvas=document.querySelector("canvas");
      range.value=String(time);range.dispatchEvent(new Event("input"));
      if(review){
        const c=canvas.getContext("2d");
        c.save();c.fillStyle="#050c19b8";c.fillRect(38,36,85,43);
        c.fillStyle="#ffe9c6";c.font="bold 25px Georgia";c.fillText("¼ ×",58,66);c.restore();
      }
      return canvas.toDataURL("image/jpeg",.97).split(",")[1];
    },{time:i<fps*duration?i/fps:5.49+(i/fps-duration)/4,review:i>=fps*duration,first:i===fps*duration});
    if(!encoder.stdin.write(Buffer.from(data,"base64")))await once(encoder.stdin,"drain");
    if(i%fps===0)console.log(i/fps);
    assert.deepEqual(errors,[]);
  }
  encoder.stdin.end();
  assert.equal((await finished)[0],0);
}finally{
  if(encoder?.exitCode===null)encoder.kill();
  await browser?.close();rmSync(temp,{recursive:true,force:true});
}
