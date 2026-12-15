import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import {test,before,after} from "node:test";
const ref="d63ec23a69958ba27504d811621036ce24743b9a";
const url=new URL("./SVECHA-Observer.html",import.meta.url).href;
const positions=[6,13,20,27,46,53];
const marks=["R","L","R","L","none","unknown"];
function fixture(){
  const seconds=Array.from({length:65},()=>({results:20,admitted:20,freshAdmitted:20}));
  const events=[[6,"R"],[8,"R"],[9,"L"],[11,"L"],[13,"R"],[20,"?"],[34,"R"],[39,"L"],[46,"L"],[53,"R"]]
    .map(([second,side])=>({second,side}));
  const slots=positions.map((start,i)=>{
    const side=i%2?"R":"L";
    const a=events.filter(e=>e.second>=start&&e.second<start+3);
    return {start,side,events:a.length,matching:a.filter(e=>e.side===side).length};
  });
  return {version:"V4.4",protocol:2,language:"ru",profile:"minimum",reason:"complete",measuredSeconds:65,
    build:{checkout:ref,distSha256:"1".repeat(64),name:"PRIVATE"},tracksStopped:true,workersStopped:true,
    cuesShown:65,maxCueLagMs:81,hz:20,p95ms:100,firstMs:6010,firstFreshAfterRevealMs:10,freshAdmittedHz:20,
    cadencePass:true,secondsAt20:65,secondsAdmitted20:65,secondsFreshAdmitted20:65,slots,seconds,events,
    notes:"PRIVATE",coordinates:["PRIVATE"]};
}
let browser,page;
const errors=[],network=[];
before(async()=>{
  browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
  page=await browser.newPage();
  page.setDefaultTimeout(3500);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(r.url()!==url)network.push(r.url());});
  await page.goto(url);
  await page.context().setOffline(true);
});
after(async()=>{
  await browser?.close();
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
});
async function lock(observations,rest){
  await page.click("#reset");
  assert(await page.isDisabled("#lock"));
  assert(await page.isHidden("#source"));
  for(const [i,key] of observations.entries())
    await page.locator(".choices").nth(i).locator("[data-choice="+key+"]").click();
  if(rest)await page.check("#rest");
  await page.click("#lock");
  assert(await page.isHidden("#marks"));
}
async function load(data){
  await page.setInputFiles("#source",{name:"PRIVATE.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await page.waitForSelector("#results:not([hidden]), #error:not(:empty)");
}
async function save(){
  const [dl]=await Promise.all([page.waitForEvent("download"),page.click("#save")]);
  const content=fs.readFileSync(await dl.path(),"utf8");
  assert.doesNotMatch(content,/PRIVATE|coordinates|notes/);
  return JSON.parse(content);
}
for(const [i,lang] of ["ru","uz","en"].entries()){
  test(lang+" · offline sample and responsive review",async()=>{
    await page.click("#reset");
    await page.setViewportSize({width:[320,390,1280][i],height:800});
    await page.selectOption("#lang",lang);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click("#demo");
    assert.equal(await page.locator("#save").count(),0);
    assert.equal(await page.locator(".stat b").first().textContent(),"2 / 5");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await lock(marks,true);
    await load({...fixture(),language:lang});
    const report=await save();
    assert.equal(report.language,lang);
    assert.deepEqual(report.totals,{attempts:4,extra:1,hit:1,wrong:1,miss:1,unresolved:1,noInput:0});
    assert.deepEqual(report.windows.map(w=>w.outcome),["hit","wrong","unresolved","miss","negative","unchecked"]);
    for(const [group,seconds,events] of [["negative",26,2],["unchecked",3,1],["back",12,1],["cover",5,1],["recovery",7,1]])
      assert.deepEqual(report.groups[group],{seconds,events,fresh20:seconds,withoutFresh:0});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  });
}
test("no assumed quiet periods or hand labels",async()=>{
  await lock(marks,false);
  await load(fixture());
  const r=await save();
  assert.equal(r.groups.negative.seconds,3);
  assert.equal(r.groups.unchecked.seconds,26);
  assert.equal(r.windows[2].recorded[0],"?");
});
test("invalid, incomplete and inconsistent reports rejected",async()=>{
  const invalid=[
    r=>r.reason="hidden",r=>r.measuredSeconds=42,r=>r.seconds.pop(),r=>r.hz=21,
    r=>r.seconds[0].freshAdmitted=21,r=>r.seconds[1].results=-1,r=>r.events[0].side="left",
    r=>r.events.reverse(),r=>r.events[0].second=65,r=>r.slots[1].matching=0,
    r=>r.slots[0].events++,r=>r.profile="<img>",r=>r.build.distSha256="a",
    r=>r.firstMs=0,r=>r.cadencePass=false
  ];
  for(const corrupt of invalid){
    const r=fixture();corrupt(r);
    assert.equal(await page.evaluate(data=>{try{validate(data);return true;}catch{return false;}},r),false,String(corrupt));
  }
  await lock(marks,false);
  await load({extra:"x".repeat(270000)});
  assert(await page.isVisible("#error"));
  assert(await page.isHidden("#results"));
});
test("unbound build, missing cues or running resources block export",async()=>{
  for(const edit of [r=>r.build.checkout=null,r=>r.build.checkout="b".repeat(40),r=>r.cuesShown=64,
    r=>r.workersStopped=false,r=>r.tracksStopped=false]){
    const r=fixture();edit(r);
    const result=await page.evaluate(({r,marks})=>compare(r,marks,false),{r,marks});
    assert.equal(result.exportable,false);
  }
  await lock(marks,false);
  await load({...fixture(),workersStopped:false});
  assert(await page.isVisible("#warning"));
  assert.equal(await page.locator("#save").count(),0);
});
test("no participant · zero attempts and zero fresh frames",async()=>{
  const data=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],"utf8")):fixture();
  if(!process.argv[2]){
    Object.assign(data,{events:[],firstMs:null,firstFreshAfterRevealMs:null,freshAdmittedHz:0,secondsAdmitted20:0,secondsFreshAdmitted20:0});
    data.slots.forEach(b=>{b.events=b.matching=0;});
    data.seconds.forEach(b=>{b.admitted=b.freshAdmitted=0;});
  }
  await lock(Array(6).fill("unknown"),false);
  await load(data);
  const r=await save();
  assert.equal(r.totals.attempts,0);
  assert.equal(r.groups.negative.seconds,0);
  assert.equal(r.groups.unchecked.withoutFresh,41);
  assert.equal(r.secondsFreshAdmitted20,0);
  assert.equal(await page.locator(".stat b").first().textContent(),"—");
});
