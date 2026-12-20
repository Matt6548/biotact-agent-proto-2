// Render every instant offline. Never use a live camera or a screen recorder.
// node scripts/capture-school.mjs OUTPUT.mp4 [vertical]
import {chromium} from "playwright";
import {build,preview} from "vite";
import {writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {soundtrack} from "../src/air/score.js";

const output=process.argv[2],portrait=process.argv[3]==="vertical",fps=30;
assert(output?.endsWith(".mp4"));
const temp=mkdtempSync(join(tmpdir(),"svecha-"));
const config={mode:"capture",logLevel:"error",build:{outDir:join(temp,"video"),copyPublicDir:false}};
const wav=join(temp,"bells.raw");
writeFileSync(wav,Buffer.from(soundtrack().buffer));
let server,browser,encoder;
try {
  await build(config);
  server=await preview({...config,preview:{host:"127.0.0.1",port:portrait?4273:4272}});
  browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
  const viewport=portrait?{width:720,height:1280}:{width:1280,height:720};
  const page=await browser.newPage({viewport,locale:"ru-RU"});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  await page.goto(server.resolvedUrls.local[0]+"legend/?lang=ru");
  await page.addStyleTag({content:`
    #film{height:100vh}#controls,#view,#time{display:none!important}
    ${portrait?"#caption{font-size:32px}#brand{font-size:32px}":""}
  `});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForSelector('#film[data-stage="3d"]');
  encoder=spawn("ffmpeg",["-nostdin","-loglevel","error","-y","-f","image2pipe","-framerate",String(fps),
    "-c:v","mjpeg","-i","-","-f","f32le","-ar","24000","-ac","1","-i",wav,
    "-threads","2","-c:v","libx264","-crf","16","-pix_fmt","yuv420p",
    "-c:a","aac","-b:a","96k","-movflags","+faststart","-t","15",output],{stdio:["pipe","inherit","inherit"]});
  const finished=once(encoder,"close");
  for(let i=0;i<15*fps;i++) {
    await page.evaluate(t=>window.seekFilm(t),i/fps);
    const data=await page.screenshot({type:"jpeg",quality:95});
    if(!encoder.stdin.write(data))await once(encoder.stdin,"drain");
    if(i%fps===0)console.log(i/fps);
    assert.deepEqual(errors,[]);
  }
  encoder.stdin.end();
  assert.equal((await finished)[0],0);
  assert.equal(await page.locator("#film").getAttribute("data-stage"),"3d");
} finally {
  if(encoder?.exitCode===null)encoder.kill();
  await browser?.close();
  await server?.close();
  rmSync(temp,{recursive:true,force:true});
}
