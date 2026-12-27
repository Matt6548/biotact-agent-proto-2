import {chromium} from "playwright";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
try{
  const p=await browser.newPage({viewport:{width:320,height:720}});
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{if(!r.url().startsWith("file:"))errors.push("unexpected request");});
  await p.goto(pathToFileURL(process.argv[2]).href);
  assert.equal(await p.textContent("#enrolled"),"0 / 20");
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const add=async i=>{
    const raw={schema:"svecha.arcade.pilot.v1",version:1,truncated:false,firstDay:20000,exportDay:20008,
      runs:[{day:20000,activeMs:62000+i,attempts:2,firstResponseMs:500+i,input:"pointer",firstOutMs:null,candles:0,outcome:"stopped"}]};
    await p.setInputFiles("#file",{name:"report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(raw))});
    await p.click("#save");
    await p.waitForFunction(()=>!document.getElementById("save").disabled);
  };
  await add(1);
  await add(1);
  await p.waitForFunction(()=>document.getElementById("note").textContent.includes("отклонена"));
  assert.equal(await p.textContent("#enrolled"),"1 / 20");
  await p.setViewportSize({width:1366,height:760});
  for(let i=2;i<=16;i++)await add(i);
  for(let i=17;i<=20;i++){await p.selectOption("#kind","missing");await p.click("#save");}
  assert.equal(await p.textContent("#response"),"16 / 20");
  assert.equal(await p.textContent("#status"),"Цель достигнута");
  assert.equal(await p.textContent("#retention"),"0 / 16");
  await p.emulateMedia({media:"print"});
  assert.equal(await p.isVisible("#entry"),false);
  assert.deepEqual(errors,[]);
  console.log("Desk OK · synthetic data only");
}finally{await browser.close();}
