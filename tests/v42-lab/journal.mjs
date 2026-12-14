// Independent black-box regression, including the one-second boundary.
// Uses the same 81 samples as e54ea14. Only delivery timing varies. No model timing claim.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const [origin,out] = process.argv.slice(2);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)||!out||fs.existsSync(out)) throw Error("Use loopback origin and new JSON file");
const browser = await chromium.launch({args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
const cases=[];
try {
  for (const [n,jitter] of [[80,false],[81,false],[81,true]]) {
    const p=await browser.newPage({permissions:["camera"],reducedMotion:"reduce"});
    await p.addInitScript(()=>{
      window.Worker = class {
        postMessage({type,bitmap}) {
          bitmap?.close();
          if(type==="init") {
            window.deliver = data=>this.onmessage({data:{type:"result",...data}});
            this.onmessage({data:{type:"ready",delegate:"CPU"}});
          }
        }
        terminate(){}
      };
    });
    await p.goto(origin);
    await p.locator("#primary-action").click();
    await p.waitForSelector(".practice-monitor");
    const sample=await p.evaluate(({n,jitter})=>{
      const positions=[...Array(32).fill(0),.08,.16,.24,.32,.4,.4,.4,.4,.4,
        ...Array.from({length:30},(_,i)=>.4*(1-(i+1)/30)),...Array(10).fill(0)];
      const checks=[];
      const original=performance.now.bind(performance);
      const checkpoints=[19,20,50,51,79,80,81,n+1];
      let first=null,last=null;
      try {
        for(let index=0;index<=n;index++) {
          const t=10000+33*index;
          const received=t+(jitter?(index<80?28:5):0);
          performance.now=()=>received;
          if(index===n)window.deliver({timestampMs:t});
          else{
            const landmarks=Array(33).fill(null), worldLandmarks=Array(33).fill(null);
            for(const i of [11,12,13,14,15,16,23,24])landmarks[i]={x:.5,y:.5,z:0,visibility:.98};
            for(const [i,x] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])
              worldLandmarks[i]={x,y:i < 20 ? .2 : .68,z:0};
            worldLandmarks[15]={x:-.25,y:.2,z:-.15};
            worldLandmarks[16]={x:.25,y:.2,z:-.15};
            worldLandmarks[15].z-=positions[index];
            window.deliver({timestampMs:t,landmarks,worldLandmarks});
          }
          const ready=document.querySelector("#camera-card").dataset.pose==="ready";
          if (ready){first??={t,received}; last={t,received};}
          if(checkpoints.includes(index+1))checks.push({sample:index+1,ready,display:document.querySelector("#live-time").textContent});
        }
      }finally{performance.now=original;}
      return {checks,captureMs:last.t-first.t,arrivalMs:last.received-first.received};
    },{n,jitter});
    if (n===80) await p.locator("#stop-camera").click();
    else {
      await p.locator(".mode-nav a").click();
      await p.locator('nav a[href="/"]').click();
    }
    await p.locator("#journal summary").click();
    const journal=await p.evaluate(()=>({
      total:document.querySelector("#all-time").textContent,
      row:document.querySelector("#sessions li span:nth-child(2)")?.textContent,
      entries:Object.keys(localStorage).filter(k=>k.startsWith("svecha.original.session.v1.")).map(k=>{
        const {seconds,movements}=JSON.parse(localStorage[k]);return {seconds,movements};
      }),
    }));
    // Derive the oracle from the input schedule, independently of the UI or journal.
    const expectedMs=(n-20)*33;
    const expectedSeconds=n===80?1:2;
    const expected="0:0"+expectedSeconds;
    const pass=sample.captureMs===expectedMs && sample.arrivalMs===expectedMs-(jitter?23:0) &&
      sample.checks.every(({sample:s,display,ready})=>ready===(s>=20&&s<=n) &&
        display==="0:0"+Math.floor(Math.max(0,Math.min(n,s)-20)*33/1000)) &&
      journal.total===expected && journal.row===expected && journal.entries.length===1 &&
      journal.entries[0].seconds===expectedSeconds && journal.entries[0].movements===1;
    cases.push({n,jitter,expectedMs,expectedSeconds,...sample,journal,pass});
    console.log(n,jitter,sample.captureMs,sample.arrivalMs,sample.checks.at(-1).display,journal.row,pass);
    await p.close();
  }
}finally{await browser.close();}
fs.writeFileSync(out,JSON.stringify(cases,null,2)+"\n");
assert.ok(cases.length===3 && cases.every(c=>c.pass),"Clock, live display, journal and totals must agree");
