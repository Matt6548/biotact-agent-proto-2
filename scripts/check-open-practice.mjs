// Build via SVECHA_DEMO=1 npm run build, then node scripts/check-open-practice.mjs.
// Synthetic camera only. No profile calls, no external origins.
import {chromium} from "playwright";
import {preview} from "vite";
import assert from "node:assert/strict";

const server=await preview({configFile:false,build:{outDir:process.argv[2]||"dist"},
  preview:{host:"127.0.0.1",port:4198,strictPort:true,headers:{
    "Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Embedder-Policy":"require-corp"}}});
const origin="http://127.0.0.1:4198";
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined,
  args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
try{
  for(const [width,height,lang,label] of [[320,640,"uz","Mashg‘ulotim"],[390,844,"en","My practice"],[1366,625,"ru","Моя практика"]]){
    const p=await browser.newPage({viewport:{width,height},permissions:["camera"],reducedMotion:"reduce"});
    p.setDefaultTimeout(12000);
    const failures=[];
    p.on("pageerror",e=>failures.push(e.message));
    await p.route("**/*",route=>{
      const u=new URL(route.request().url());
      if(u.origin===origin&&!u.pathname.startsWith("/api/"))return route.continue();
      failures.push(u.origin+u.pathname);
      return route.abort();
    });
    await p.addInitScript(()=>{
      const media=navigator.mediaDevices,open=media.getUserMedia.bind(media);
      window.starts=0;
      media.getUserMedia=async opts=>{
        window.starts++;
        const stream=await open(opts);
        window.track=stream.getVideoTracks()[0];
        return stream;
      };
      window.Worker=class{
        postMessage({type,bitmap}){
          bitmap?.close();
          if(type==="init"){
            window.generation=(window.generation||0)+1;window.frame=data=>this.onmessage({data:{type:"result",...data}});
            this.onmessage({data:{type:"ready",delegate:"CPU"}});
          }
        }
        terminate(){window.stopped=true;}
      };
    });
    await p.goto(origin+"/air/?intro=1&scene=rain&lang="+lang);
    await p.waitForSelector("#welcome");
    assert.equal(await p.textContent("#account"),label);
    assert.equal(await p.evaluate(()=>window.starts),0);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.click("#begin-camera");
    await p.waitForFunction(()=>window.frame);
    await p.evaluate(()=>{
      const real=performance.now.bind(performance),end=real();
      const landmarks=[];
      for(const [i,x] of [[11,.66],[12,.34],[15,.62]])landmarks[i]={x,y:.4,visibility:1};
      try{
        for(let i=0;i<=12;i++){
          const stamp=end-(12-i)*100;
          performance.now=()=>stamp;
          window.frame({timestampMs:stamp,landmarks});
        }
      }finally{performance.now=real;}
    });
    await p.click("#account");
    assert.equal(await p.isVisible("#identity"),false);
    assert.match(await p.innerText("#elapsed"),/0:01$/);
    assert.deepEqual(await p.evaluate(()=>[window.track.readyState,window.stopped,localStorage.length]),["ended",true,0]);
    p.once("dialog",d=>d.accept());
    await p.click("#erase");
    assert.match(await p.innerText("#elapsed"),/0:00$/);
    await p.click("#slot-sun");
    assert.equal(await p.evaluate(()=>localStorage.length),1);
    await p.click("#dismiss");
    await p.click("#guide");
    await p.click("#begin-camera");
    await p.waitForFunction(()=>window.starts===2&&window.generation===2);
    await p.waitForFunction(()=>document.querySelector("#preview video").srcObject?.active);
    await p.evaluate(()=>{
      const real=performance.now.bind(performance),end=real();
      const landmarks=[];
      for(const [i,x] of [[11,.66],[12,.34],[15,.62]])landmarks[i]={x,y:.4,visibility:1};
      try{for(let i=0;i<=12;i++){
        const stamp=end-(12-i)*100;
        performance.now=()=>stamp;
        window.frame({timestampMs:stamp,landmarks});
      }}finally{performance.now=real;}
    });
    await p.click("#account");
    assert.match(await p.innerText("#elapsed"),/0:01.*1$/);
    await p.reload();
    await p.click("#account");
    assert.match(await p.innerText("#elapsed"),/0:00$/);
    await p.click("#slot-sun");
    assert.match(await p.innerText("#elapsed"),/0:01.*1$/);
    p.once("dialog",d=>d.accept());
    await p.click("#erase");
    assert.equal(await p.evaluate(()=>localStorage.length),0);
    await p.click("#dismiss");
    await p.click("#guide");
    await p.waitForSelector("#welcome");
    await p.click("#begin-touch");
    assert.equal(await p.evaluate(()=>window.starts),0);
    assert.deepEqual(failures,[]);
    console.log(lang,width,"OK");
    await p.close();
  }
}finally{await browser.close();await server.httpServer.close();}
