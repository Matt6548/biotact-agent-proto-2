import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
const origin="http://127.0.0.1:4781";
try{
 for(const [w,h,lang] of [[1366,625,"ru"],[390,844,"ru"],[320,640,"uz"],[360,740,"en"],[1440,900,"en"],[740,360,"ru"]]){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:w<820});
 let errors=[];p.setDefaultTimeout(3500);
 p.on("pageerror",e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).origin!==origin)errors.push(r.url())});
 await p.clock.install({time:new Date("2026-12-21T00:00:00Z")});
 await p.clock.pauseAt(new Date("2026-12-21T00:01:00Z"));
 await p.goto(origin+"/?lang="+lang);
 await p.evaluate(async()=>{const img=new Image();img.src="./src/air/monsoon.webp";await img.decode()});
 await p.clock.runFor(200);
 const measure=()=>p.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('#fast').getBoundingClientRect().bottom]);
 console.log(w,await measure(),errors);assert.equal((await measure())[0],w);
 assert((await measure())[1]<=h);
 const click=selector=>p.locator(selector).evaluate(n=>n.click());
 await click("#fast");await p.clock.runFor(900);assert(await p.isVisible("#relight"));assert.equal(await p.locator("li.done").count(),0);
 await click("#relight");await p.clock.runFor(600);
 const rect=await p.locator('canvas').boundingBox();
 const swipe=async(n,reverse)=>{
   for(let i=0;i<=n;i++){
     if(i)await p.clock.runFor(50);
     await p.mouse.move(rect.x+rect.width*(reverse ? .8-.6*i/n : .2+.6*i/n),rect.y+rect.height*.39);
     if(i===0)await p.mouse.down();
   }
   await p.mouse.up();await p.clock.runFor(400);
 }
 await swipe(18,false);assert(await p.isVisible("#lean.done"));await swipe(7,true);
 assert(await p.isVisible("#retry"));assert(await p.isVisible("#relight"));await p.clock.runFor(3200);
 assert(!(await p.isVisible("#relight")));await click("#retry");assert.equal(await p.locator("li.done").count(),0);
 await click('button[lang="uz"]');assert.equal(await p.locator("html").getAttribute("lang"),"uz");
 await p.evaluate(()=>Object.defineProperty(navigator,"share",{value:undefined}));await click("#share");assert.equal(await p.locator("#link").inputValue(),origin+"/?lang=uz");
 assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length,document.querySelectorAll('video').length]),[0,0,0]);
 assert.deepEqual(errors,[]);await p.close();
 }
}finally{await b.close()}
