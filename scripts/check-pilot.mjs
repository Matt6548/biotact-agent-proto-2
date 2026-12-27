// Smoke tests on local files and a clean publisher build. No real people.
import {chromium} from "playwright";
import {preview} from "vite";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {cohort} from "./cohort.mjs";
const [html,dir]=process.argv.slice(2);
assert(html&&dir);
const file=pathToFileURL(resolve(html)).href;
const browser=await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH||undefined});
const failures=[];
let server;
try{
  for(const [width,height,language] of [[320,600,"ru"],[360,640,"uz"],[390,844,"en"],[1366,625,"ru"],[1440,900,"en"]]){
    const page=await browser.newPage({viewport:{width,height},acceptDownloads:true});
    page.setDefaultTimeout(8000);
    page.on("pageerror",e=>failures.push(e.message));
    page.on("request",r=>{if(!r.url().startsWith(file))failures.push("unexpected network");});
    page.on("console",msg=>{if(msg.type()==="error")failures.push(msg.text().slice(0,120));});
    await page.goto(file);
    if(language!=="ru"){
      await page.click('#pilot-languages [lang="'+language+'"]');
      await page.waitForFunction(lang=>document.documentElement.lang===lang,language);
    }
    assert(await page.isVisible("#pilot-panel"));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
      document.querySelector("#pilot-panel").scrollWidth<=document.querySelector("#pilot-panel").clientWidth));
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await page.click("#pilot-close");
    await page.mouse.click(140,230);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await page.click("#pilot-toggle");
    await page.click("#pilot-start");
    await page.mouse.click(width/2,height*.42);
    await page.click("#pilot-toggle");
    await page.click("#pilot-stop");
    const [download]=await Promise.all([page.waitForEvent("download"),page.click("#pilot-download")]);
    const raw=readFileSync(await download.path(),"utf8");
    const data=cohort([{slot:1,kind:"solo",raw}]);
    assert.equal(data.firstResponse60,0);assert.equal(data.noInput,0);assert.equal(data.d7Unknown,1);
    page.once("dialog",d=>d.accept());
    await page.click("#pilot-clear");
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await page.close();
    console.log(language,width,"offline opt-in, local export and deletion OK");
  }
  server=await preview({configFile:false,build:{outDir:resolve(dir)},preview:{host:"127.0.0.1",port:4197,strictPort:true}});
  const page=await browser.newPage();
  page.on("pageerror",e=>failures.push(e.message));
  await page.goto("http://127.0.0.1:4197/?pilot=1&lang=ru");
  await page.waitForSelector("#wax svg");
  assert.equal(await page.locator("#pilot-ui").count(),0);
  await page.keyboard.press("ArrowLeft");
  await page.waitForSelector('main[data-out]',{timeout:6000});
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  assert.deepEqual(failures,[]);
  console.log("Publisher isolation OK");
}finally{await browser.close();await server?.httpServer.close();}
