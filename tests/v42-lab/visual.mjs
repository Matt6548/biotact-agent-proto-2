// Run with "node tests/v42-lab/visual.mjs OUTPUT_DIR" after npm ci.
// One real WebGL renderer, no camera, no product-only test hooks or clock overrides.
import assert from "node:assert/strict";
import fs from "node:fs";
import {chromium} from "playwright";
import {createServer} from "vite";

const out = process.argv[2];
if (!out || fs.existsSync(out + "/visual.json")) throw Error("Choose a fresh output directory");
fs.mkdirSync(out, {recursive:true});
const server = await createServer({server:{host:"127.0.0.1",port:4310,strictPort:true,hmr:false}});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({executablePath:process.env.CANDLE_E2E_CHROMIUM_PATH || undefined});
  const page = await browser.newPage({viewport:{width:731,height:604}});
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(m.type()==="error" && /shader|webglprogram/i.test(m.text())) errors.push(m.text());});
  await page.route("**/*", route=>{
    const url = new URL(route.request().url());
    if (url.origin!=="http://127.0.0.1:4310") {errors.push("outside origin"); return route.abort();}
    if (url.pathname==="/scene.html") return route.fulfill({contentType:"text/html",body:
      '<style>body{margin:0;background:#141412}canvas,main{display:block;width:100vw;height:100vh}</style><main></main>'});
    return route.continue();
  });
  await page.goto("http://127.0.0.1:4310/scene.html");
  await page.evaluate(async ()=>{
    const {CandleRenderer} = await import("/src/render/candle-renderer.js");
    const {FlameModel} = await import("/src/core/flame-model.js");
    const r = new CandleRenderer(document.querySelector("main"));
    const model = new FlameModel();
    const submit = r.renderer.render.bind(r.renderer);
    window.draws = 0;
    r.renderer.render = (...args)=>{ window.draws++; return submit(...args); };
    window.sceneTest = {r,model};
  });
  const results = [];
  for (const [tier, cap, shells] of [["off",731*604,2],["balanced",300000,1],["low",150000,0],["minimum",75000,0]]) {
    const stats = () => page.evaluate(()=>sceneTest.r.getRenderMetrics());
    const shot = phase => page.screenshot({path:out+"/"+tier+"-"+phase+".png"});
    const start = await page.evaluate(tier=>{
      const {r,model}=sceneTest;
      r.setTrackingBudget(tier!=="off",tier);
      model.reset();
      r.reset();
      return {draws,at:performance.now()};
    },tier);
    await page.waitForTimeout(1200);
    const rate = await page.evaluate(start=>(draws-start.draws)*1000/(performance.now()-start.at),start);
    const steady = await stats();
    assert.equal(steady.trackingBudget,tier);
    assert.equal(steady.visibleShells,shells);
    assert.ok(steady.canvasWidth*steady.canvasHeight<=cap && steady.canvasWidth>0);
    assert.ok(steady.flameAlive>.95 && steady.cameraFov===46 && rate>0);
    await shot("steady");
    const tilts = [];
    for (const direction of [-1,1]) {
      await page.evaluate(direction=>{
        const {r,model}=sceneTest;
        model.reset();
        model.applyAirImpulse({impulse:1,direction});
        r.setState(model.step(.1));
      },direction);
      await page.waitForFunction(dir=>sceneTest.r.getRenderMetrics().flameTilt*dir>.09,direction);
      tilts.push((await stats()).flameTilt);
    }
    await shot("tilt");
    const t0 = await page.evaluate(()=>{
      const {r,model}=sceneTest;
      r.setState(model.applyAirImpulse({impulse:2,alignment:1,distance:.1}));
      return performance.now();
    });
    await page.waitForFunction(()=>sceneTest.r.getRenderMetrics().smokeOpacity>.15);
    const smoke = await stats();
    assert.ok(smoke.flameAlive<.12);
    await page.waitForTimeout(1150);
    await shot("smoke");
    await page.waitForFunction(()=>sceneTest.r.smokeLife===0);
    const clearMs = await page.evaluate(t=>performance.now()-t,t0);
    const clear = await stats();
    assert.equal(clear.smokeOpacity,0);
    assert.equal(clear.flameAlive,0);
    await page.evaluate(()=>{
      const {r,model}=sceneTest;
      model.reset();
      r.setState(model.snapshot());
    });
    await page.waitForFunction(()=>sceneTest.r.getRenderMetrics().flameAlive>.95);
    const relit = await stats();
    assert.equal(relit.smokeOpacity,0);
    await shot("relit");
    await page.evaluate(()=>sceneTest.r.setTrackingBudget(false));
    assert.equal((await stats()).trackingBudget,"off");
    results.push({tier,submissionHz:rate,steady,tilts,smoke,clearMs,clear,relit});
    console.log(tier,rate.toFixed(2),"WebGL submissions/s",clearMs.toFixed(0),"ms to clear");
  }
  await page.evaluate(()=>sceneTest.r.dispose());
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+"/visual.json",JSON.stringify(results,null,2)+"\n");
} finally {
  await browser?.close();
  await server.close();
}
