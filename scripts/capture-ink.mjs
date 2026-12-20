// Render every instant offline. Never use a live camera or a screen recorder.
// node scripts/capture-ink.mjs OUTPUT.mp4 [ru|uz|en]
import {chromium} from "playwright";
import {build,preview} from "vite";
import {writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {rainScore,RATE,LENGTH} from "../src/ink/sound.js";

const output=process.argv[2],lang=process.argv[3]??"ru",fps=30;
assert(output?.endsWith(".mp4") && ["ru","uz","en"].includes(lang));
const temp=mkdtempSync(join(tmpdir(),"svecha-"));
const config={mode:"capture",logLevel:"error",build:{outDir:join(temp,"video"),copyPublicDir:false}};
const wav=join(temp,"bells.raw");
writeFileSync(wav,Buffer.from(rainScore().buffer));
let server,browser,encoder;
try {
  await build(config);
  server=await preview({...config,preview:{host:"127.0.0.1",port:4274}});
  browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
  const viewport={width:1280,height:720};
  const page=await browser.newPage({viewport,locale:"ru-RU"});
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  await page.goto(server.resolvedUrls.local[0]+"ink/?lang="+lang);
  await page.addStyleTag({content:`
    body,main{display:block;width:100%;margin:0;padding:0}
    #stage{width:100%}header,footer{display:none}
    #text{font-size:35px}
  `});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForSelector('body[data-ready=yes]');
  encoder=spawn("ffmpeg",["-nostdin","-loglevel","error","-y","-f","image2pipe","-framerate",String(fps),
    "-c:v","mjpeg","-i","-","-f","f32le","-ar",String(RATE),"-ac","1","-i",wav,
    "-threads","2","-c:v","libx264","-crf","16","-pix_fmt","yuv420p",
    "-c:a","aac","-b:a","96k","-movflags","+faststart","-t",String(LENGTH),output],{stdio:["pipe","inherit","inherit"]});
  const finished=once(encoder,"close");
  for(let i=0;i<LENGTH*fps;i++) {
    await page.evaluate(t=>window.seekInk(t),i/fps);
    const data=await page.screenshot({type:"jpeg",quality:96});
    if(!encoder.stdin.write(data))await once(encoder.stdin,"drain");
    if(i%fps===0)console.log(i/fps);
    assert.deepEqual(errors,[]);
  }
  encoder.stdin.end();
  assert.equal((await finished)[0],0);
  assert.equal(await page.locator("canvas").count(),1);
} finally {
  if(encoder?.exitCode===null)encoder.kill();
  await browser?.close();
  await server?.close();
  rmSync(temp,{recursive:true,force:true});
}
