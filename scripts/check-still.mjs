import {chromium} from "playwright";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
const b=await chromium.launch();
try{
  for(const [width,height,lang] of [[1440,900,"ru"],[1366,625,"uz"],[390,844,"ru"],
    [360,740,"en"],[320,640,"uz"],[740,360,"ru"]]){
    const page=await b.newPage({offline:true,reducedMotion:"reduce",viewport:{width,height},hasTouch:width<800});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(r.url().startsWith("http"))errors.push(r.url());});
    const url=pathToFileURL(process.argv[2]);url.searchParams.set("lang",lang);
    await page.goto(url.href);
    await page.waitForSelector("body[data-ready=yes]");
    const bounds=await page.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector("footer").getBoundingClientRect().bottom]);
    assert.equal(bounds[0],width);
    assert.ok(bounds[1]<=height+1,JSON.stringify({width,height,bounds}));
    for(const [at,state] of [[3.16,"lean"],[6.4,"out"],[9.24,"relight"],[10,"lit"]]){
      await page.locator("#time").fill(String(at));
      assert.equal(await page.locator("canvas").getAttribute("data-flame"),state);
    }
    await page.click("#sound");
    await page.waitForSelector("#sound[aria-pressed=true]");
    await page.click("#study");
    await page.click("#watch");
    await page.click("#join");
    assert.equal(await page.locator("#camera").isVisible(),false);
    await page.click("#still-link");
    await page.waitForSelector("body[data-ready=yes]");
    assert.equal(await page.locator("html").getAttribute("lang"),lang);
    assert.deepEqual(errors,[]);
    console.log({width,height,lang,bounds});
    await page.close();
  }
}finally{await b.close();}
