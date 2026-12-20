// Running after portable.mjs --ink is optional. The browser clock is real.
// Report free-running pointer outcomes separately from fixed-input tests.
import {chromium} from "playwright";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";

const file=process.argv[2];
assert(file?.endsWith(".html"));
const b=await chromium.launch();
try {
  for(const [width,height,lang] of [[1440,900,"ru"],[1366,625,"uz"],[390,844,"en"],
    [360,740,"uz"],[320,640,"ru"],[740,360,"ru"]]){
    const page=await b.newPage({viewport:{width,height},offline:true});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(r.url().startsWith("http"))errors.push("external");});
    const url=pathToFileURL(file);
    url.searchParams.set("lang",lang);
    await page.goto(url.href);
    await page.waitForSelector("body[data-ready=yes]");
    await page.locator("#time").fill("10.53");
    await page.click("#try");
    await page.waitForSelector("canvas[data-wick=lit]");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    const r=await page.locator("canvas").boundingBox();
    await page.mouse.move(r.x+r.width*.37,r.y+r.height*.5);
    await page.mouse.down();
    for(let i=1;i<=15;i++)await page.mouse.move(r.x+r.width*(.37+.04*i),r.y+r.height*.5);
    await page.mouse.up();
    const out=await page.waitForSelector("canvas[data-wick=out]",{timeout:450})
      .then(()=>true,e=>{if(e.name!=="TimeoutError")throw e;return false;});
    console.log({width,height,lang,out});
    await page.click("#join");
    await page.click("#fast");
    await page.waitForSelector("#effect[data-state=out]");
    assert.equal(await page.locator("html").getAttribute("lang"),lang);
    assert.equal(await page.locator("#camera").isVisible(),false);
    await page.click("#ink-link");
    await page.waitForSelector("body[data-ready=yes]");
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await b.close();}
