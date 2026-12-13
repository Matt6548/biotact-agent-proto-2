// Synthetic observer input only. No site, camera, volunteer or saved research data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH || undefined});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => { if (!req.url().startsWith("file:")) errors.push(req.url()); });
  await page.goto(new URL("../../docs/v43/observer.html",import.meta.url).href);
  assert.equal(await page.locator("fieldset").count(),10);
  assert.equal(await page.locator("#save").isDisabled(),true);
  assert.equal(await page.locator("tbody td").first().innerText(),"—");
  const field = (index,name) => page.locator("fieldset").nth(index).locator("select[name="+name+"]");
  await page.locator("#goB").click();
  assert.ok(await field(5,"state").evaluate(el=>el===document.activeElement));
  await page.locator("#goA").click();
  assert.ok(await field(0,"state").evaluate(el=>el===document.activeElement));
  // A denied request must neither allow a hit nor carry a stale result after a retry.
  await field(0,"state").selectOption("seen");
  await field(0,"camera").selectOption("deny");
  assert.equal(await field(0,"first").isDisabled(),true);
  await field(0,"camera").selectOption("later");
  assert.equal(await field(0,"first").inputValue(),"");
  await page.evaluate(() => {
    for (const [i,row] of [...document.querySelectorAll("fieldset")].entries()) {
      const set = (key,value) => { row.querySelector("select[name="+key+"]").value=value; };
      set("state",i===9?"absent":"seen");
      set("camera",i===0?"later":i<5?"allow":i===5?"deny":"unused");
      set("unsupported",i===6?"yes":"no");
      set("mode",i<3?"three":i<5?"free":"demo");
      set("start","yes");
      set("first","yes");
      set("again",i%2?"yes":"no");
      set("next",i===0?"yes":"");
      set("obstacle",i===5?"trust":"none");
    }
    document.querySelector("select").dispatchEvent(new Event("change",{bubbles:true}));
  });
  for(const width of [320,360,390,1366]) {
    await page.setViewportSize({width,height:625});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Overflow at "+width);
  }
  const [file] = await Promise.all([page.waitForEvent("download"),page.locator("#save").click()]);
  const report = JSON.parse(await readFile(await file.path(),"utf8"));
  const g = report.groups;
  assert.deepEqual(Object.keys(report),["count","groups","obstacles"]);
  assert.deepEqual([report.count,g.A.count,g.B.count,g.ACamera.count,g.BCamera.count],[10,5,5,5,0]);
  assert.deepEqual(g.all.start,{yes:9,missing:1});
  assert.deepEqual(g.all.first,{yes:5,missing:1});
  assert.deepEqual(g.allowed.first,{yes:5,missing:0});
  assert.deepEqual(g.all.next,{yes:1,missing:9});
  assert.deepEqual([g.three.count,g.free.count,g.A.again.yes,g.B.again.yes],[3,2,2,2]);
  assert.deepEqual([g.denied.count,g.unavailable.count,g.absent.count,report.obstacles.trust],[2,1,1,1]);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  page.once("dialog",d=>d.accept());
  await page.locator("#clear").click();
  assert.equal(await page.locator("#save").isDisabled(),true);
  assert.deepEqual(errors,[]);
  console.log("PASS · observer sheet · synthetic inputs, no network requests ·",browser.version());
} finally { await browser.close(); }
