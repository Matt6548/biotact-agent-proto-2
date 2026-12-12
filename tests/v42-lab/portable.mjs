// Point only at PORTABLE_SERVER.py running the unpacked Windows candidate.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const out = process.argv[2];
if (!out || fs.existsSync(out+"/portable.json")) throw Error("Choose a fresh output directory");
fs.mkdirSync(out,{recursive:true});
const origin = "http://127.0.0.1:4306";
const browser = await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH || undefined});
try {
  const snapshots = [], errors = [];
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await page.route("**/*",route=>{
    const url = new URL(route.request().url());
    if (url.origin !== origin || /\.task$|\.wasm$/.test(url.pathname)) {
      errors.push("Unexpected request in camera-off demo");
      return route.abort();
    }
    return route.continue();
  });
  page.on("pageerror", e=>errors.push(e.message));
  for(const [width,height,lang] of [[1440,900,"ru"],[1366,625,"ru"],[390,844,"ru"],[360,800,"en"],[320,720,"uz"]]) {
    await page.setViewportSize({width,height});
    const response = await page.goto(origin+"/?lang="+lang,{waitUntil:"networkidle"});
    assert.match(await response.text(),/SVECHA Original V4\.2/);
    assert.match(response.headers()["content-security-policy"],/connect-src 'self'/);
    assert.match(response.headers()["permissions-policy"],/camera=\(self\)/);
    const canvas = page.locator("#target-canvas canvas");
    await canvas.waitFor();
    for(const [stage,name] of [[".scene","candle"],[".arena","studio"]]){
      await page.locator(stage).waitFor();
      const box = await page.locator(stage).boundingBox();
      const metrics = await page.evaluate(()=>({
        language:document.documentElement.lang,overflow:document.documentElement.scrollWidth-innerWidth,
        resourceBytes:performance.getEntriesByType("resource").reduce((n,e)=>n+e.decodedBodySize,0)
      }));
      metrics.jsHeap = (await cdp.send("Runtime.getHeapUsage")).usedSize;
      assert.equal(metrics.language,lang);
      assert.ok(metrics.overflow<=1 && box.y+box.height<=height+1 && box.height>245);
      snapshots.push({width,height,name,box,...metrics});
      await page.screenshot({path:out+"/"+name+"-"+width+"-"+lang+".png"});
      if(name==="candle"){
        if(width===390){
          await page.locator("#demo-out").click();
          await page.waitForFunction(()=>document.querySelector("#target-canvas canvas").candleRenderStats().smokeOpacity>.19);
          await page.waitForTimeout(750);
          await page.screenshot({path:out+"/smoke-390.png"});
          await page.locator("#reset").click();
          await page.waitForFunction(()=>document.querySelector("#target-canvas canvas").candleRenderStats().flameAlive>.95);
          await page.locator("#display-mode").click();
          await page.waitForSelector(".fallback-flame");
          await page.screenshot({path:out+"/lite-390.png"});
          await page.locator("#display-mode").click();
          await canvas.waitFor();
        }
        assert.equal(await page.locator("#session-count").textContent(),"0");
        await page.locator(".mode-nav a").click();
      }else{
        await page.locator('nav a[href^="/"]').first().click();
        await page.locator("#primary-action").waitFor();
      }
    }
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+"/portable.json",JSON.stringify({browser:browser.version(),errors,snapshots},null,2)+"\n");
} finally {await browser.close();}
