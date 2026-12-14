import {test, expect} from "@playwright/test";

test("budget is opt-in, follows camera ownership and releases on pause and exit", async ({page}) => {
  test.setTimeout(60000);
  await page.goto("/");
  const canvas = page.locator("#target-canvas canvas");
  const stats = () => canvas.evaluate(el=>el.candleRenderStats());
  const tier = async () => (await stats()).trackingBudget;
  const budget = page.locator("#auto-budget");
  await expect(budget).not.toBeChecked();
  await budget.check();
  expect(await tier()).toBe("off");
  await page.reload();
  await expect(budget).toBeChecked();
  for (const end of ["#primary-action","#stop-camera"]) {
    await page.locator("#primary-action").click();
    await expect.poll(tier).toBe("minimum");
    const active = await stats();
    expect(active.canvasWidth * active.canvasHeight).toBeLessThanOrEqual(75000);
    expect(active.canvasWidth).toBeGreaterThan(0);
    await expect(page.locator(".practice-monitor")).toBeVisible();
    await expect(page.locator(".flame-demo")).toBeHidden();
    await page.locator("#display-mode").click();
    await expect(budget).toBeDisabled();
    await page.locator("#display-mode").click();
    await expect.poll(tier).toBe("minimum");
    await page.locator(end).click();
    await expect.poll(tier).toBe("off");
  }
  await expect(page.locator(".practice-monitor")).toBeHidden();
  await expect(page.locator("#session-count")).toHaveText("0");
});

test("positive synthetic motion crosses the real analyzer, loses pose and stores aggregates once", async ({page}) => {
  // Deterministic worker reply fixture only. This does not measure model accuracy or speed.
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>{
    window.Worker = class {
      postMessage({type,bitmap}) {
        bitmap?.close();
        if (type !== "init") return;
        window.reply = data => this.onmessage({data:{type:"result",...data}});
        this.onmessage({data:{type:"ready",delegate:"CPU"}});
      }
      terminate() {}
    };
  });
  await page.goto("/");
  await page.locator("#primary-action").click();
  await expect(page.locator(".practice-monitor")).toBeVisible();
  await expect(page.locator("#live-rate")).toHaveText("0");
  await expect(page.locator("#practice-status")).toContainText("Нет новых кадров");
  await page.evaluate(()=>{
    const now = performance.now.bind(performance);
    const positions = [
      ...Array(32).fill(0), .08,.16,.24,.32,.4,.4,.4,.4,.4,
      ...Array.from({length:30},(_,i)=>.4*(1-(i+1)/30)), ...Array(10).fill(0),
    ];
    let t = now() - (positions.length + 1) * 33;
    performance.now = () => t;
    try {
      for (const x of positions) {
        const landmarks = Array(33).fill(null), worldLandmarks = Array(33).fill(null);
        for (const i of [11,12,13,14,15,16,23,24]) landmarks[i]={x:.5,y:.5,z:0,visibility:.98};
        for(const [i,x] of [[11,-.25],[12,.25],[23,-.16],[24,.16]])
          worldLandmarks[i]={x,y:i < 20 ? .2 : .68,z:0};
        worldLandmarks[15]={x:-.25,y:.2,z:-.15};
        worldLandmarks[16]={x:.25,y:.2,z:-.15};
        worldLandmarks[15].z-=x;
        window.reply({landmarks,worldLandmarks,timestampMs:t});
        t+=33;
      }
      window.reply({timestampMs:t});
    } finally { performance.now = now; }
  });
  await expect(page.locator("#live-count")).toHaveText("1");
  // 81 samples. The first admissible one is #20, leaving 61 × 33 ms = 2013 ms.
  await expect(page.locator("#live-time")).toHaveText("0:02");
  await expect(page.locator("#setup-state")).toContainText("Встань перед камерой");
  await page.locator(".mode-nav a").click();
  await page.locator('nav a[href="/"]').click();
  await page.locator("#journal summary").click();
  await expect(page.locator("#session-count")).toHaveText("1");
  await expect(page.locator("#all-movements")).toHaveText("1");
  const rows = () => page.evaluate(()=>Object.keys(localStorage)
    .filter(k=>k.startsWith("svecha.original.session.v1.")).map(k=>JSON.parse(localStorage[k])));
  expect(await rows()).toEqual([{at:expect.any(Number),seconds:2,movements:1}]);
  page.once("dialog",dialog=>dialog.dismiss());
  await page.locator("#clear-sessions").click();
  expect(await rows()).toHaveLength(1);
  page.once("dialog",dialog=>dialog.accept());
  await page.locator("#clear-sessions").click();
  expect(await rows()).toEqual([]);
});

test("private storage denial leaves the translated demo usable", async ({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new DOMException("blocked","SecurityError");}}));
  await page.goto("/?lang=uz");
  await page.locator("#journal summary").click();
  await expect(page.locator("#storage-notice")).toContainText("tarix");
  await expect(page.locator("#clear-sessions")).toBeDisabled();
  await page.locator("#demo-out").click();
  await expect(page.locator("#flame-state")).toHaveText("Alanga so‘ndi");
});
