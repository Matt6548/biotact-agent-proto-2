// Same assertions for the untouched #46 and the V4.3 build. No camera is opened.
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [origin, out] = process.argv.slice(2);
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !out || fs.existsSync(out)) throw Error("Supply localhost origin and a fresh evidence directory");
fs.mkdirSync(out, {recursive:true});
const browser = await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH || undefined});
const errors = [], rows = [];
const expectations = {
  ru:["Нет доступа к камере. Проверь разрешение в браузере","Повторить","Демо без камеры"],
  uz:["Kameraga ruxsat yo‘q. Brauzer ruxsatini tekshiring","Qayta urinish","Kamerasiz namoyish"],
  en:["Camera access denied. Check your browser permissions","Try again","Camera-free demo"]
};
try {
  const page=await browser.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(()=>{
    window.calls=0;
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{
      window.calls++;
      throw new DOMException("sensitive-fixture-detail","NotAllowedError");
    }});
  });
  const inspect=()=>page.evaluate(()=>{
    const box = selector=>{
      const el=document.querySelector(selector);
      if(!el) return null;
      const {x,y,width,height,bottom,right}=el.getBoundingClientRect();
      return {text:el.textContent.trim(),y:Math.round(y),bottom:Math.ceil(bottom),
        fits:x>=-0.5 && y>=0 && bottom<=innerHeight+0.5 && right<=innerWidth+0.5 &&
          width>0 && height>0 && el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1};
    };
    return {calls,overflow:document.documentElement.scrollWidth>innerWidth,scrollY,
      primary:box("#primary-action"),status:box("#practice-status"),demo:box("#try-demo"),setupY:box("#setup-state")?.y,
      leaks:document.body.textContent.includes("sensitive-fixture-detail")};
  });
  const fits=s=>!s.overflow && s.scrollY===0 && s.primary?.fits && s.status?.fits && s.demo?.fits;
  for (const [width,height] of [[390,844],[320,568],[360,640],[1366,625]]) {
    await page.setViewportSize({width,height});
    for (const [lang,[message,retry,demo]] of Object.entries(expectations)) {
      await page.goto(origin+"/?lang="+lang);
      const go=page.locator("#primary-action");
      await go.waitFor();
      await page.waitForSelector("#target-canvas canvas");
      const initial=await inspect();
      await go.press("Enter");
      await page.waitForFunction(()=>window.calls===1 && !document.querySelector("#primary-action").disabled);
      const denied=await inspect();
      await page.screenshot({path:out+"/"+width+"-"+lang+".png"});
      const steps=[initial.calls,denied.calls];
      let demoOK=false,retryOK=false;
      if(denied.demo?.fits){
        await page.locator("#try-demo").press("Space");
        const after=await inspect();
        steps.push(after.calls);
        demoOK=fits(after) && await page.locator("#flame-state").textContent()!==initialFlame(lang) &&
          await page.locator("#session-count").textContent()==="0" && await page.locator("#live-count").textContent()==="0";
        await go.press("Enter");
        await page.waitForFunction(()=>window.calls===2 && !document.querySelector("#primary-action").disabled);
        const retried=await inspect();
        steps.push(retried.calls);
        retryOK=fits(retried) && retried.status.text.includes(message);
      }
      const pass=!!(fits(initial) && fits(denied) && denied.status.text.includes(message) && denied.primary.text===retry &&
        denied.demo.text===demo && !denied.leaks && demoOK && retryOK && steps.join()==="0,1,1,2");
      rows.push({width,height,lang,steps,denied,demoOK,retryOK,pass});
    }
  }
} finally { await browser.close(); }
function initialFlame(lang){return {ru:"Пламя спокойно",uz:"Alanga sokin",en:"Flame steady"}[lang];}
const report={browser:browser.version(),passed:rows.filter(r=>r.pass).length,errors,rows};
fs.writeFileSync(out+"/entry.json",JSON.stringify(report,null,2)+"\n");
console.log(report.passed,"/ 12",errors);
assert.deepEqual(errors,[]);
assert.equal(report.passed,12);
