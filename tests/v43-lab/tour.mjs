// Only this loopback build is recorded. No permissions, camera, storage history or players.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const [origin,out] = process.argv.slice(2);
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)&&out&&!fs.existsSync(out));
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
try {
  const viewport={width:390,height:844};
  const page=await browser.newPage({viewport,recordVideo:{dir:out,size:viewport}});
  const errors=[];
  await page.addInitScript(()=>{
    window.requests=0;
    navigator.mediaDevices.getUserMedia=async()=>{window.requests++; throw Error("unexpected request");};
  });
  await page.route("**/*",r=>{
    const u=new URL(r.request().url());
    if(/^https?:$/.test(u.protocol)&&u.origin!==origin){errors.push("external");return r.abort();}
    return r.continue();
  });
  page.on("pageerror",()=>errors.push("runtime"));
  await page.goto(origin+"/?lang=ru");
  await page.waitForSelector('#target-canvas[data-renderer-kind="webgl"] canvas');
  await page.waitForTimeout(650);
  await page.screenshot({path:out+"/first.png"});
  await page.waitForTimeout(1200);
  await page.locator("#try-demo").click();
  await page.waitForTimeout(1650);
  await page.locator("#try-demo").click();
  assert.equal(await page.locator("#flame-state").textContent(),"Пламя погасло");
  await page.waitForTimeout(1350);
  await page.locator("#reset").click();
  await page.waitForTimeout(1000);
  await page.locator("#three-responses").click();
  await page.waitForTimeout(800);
  await page.locator("#demo-tilt").click();
  await page.waitForTimeout(1400);
  assert.deepEqual(await page.evaluate(()=>[window.requests,document.querySelector("#session-count").textContent,
    document.querySelector("#live-count").textContent,document.querySelectorAll("#three-responses .lit").length]),[0,"0","0",0]);
  assert.deepEqual(errors,[]);
  await page.close();
  await page.video().saveAs(out+"/tour.webm");
  const desktop=await browser.newPage({viewport:{width:1366,height:625}});
  await desktop.goto(origin+"/?lang=ru");
  await desktop.waitForSelector('#target-canvas[data-renderer-kind="webgl"] canvas');
  await desktop.waitForTimeout(850);
  await desktop.screenshot({path:out+"/desktop.png"});
  await desktop.close();
} finally {await browser.close();}
