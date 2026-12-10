import { test, expect } from "@playwright/test";

for (const [width, height] of [[1440,900], [1366,625], [390,844], [360,800], [320,720]]) {
  test(`both practice stages and navigation at ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({width, height});
    await page.goto("/");
    for (const [route, stage] of [["original", ".scene"], ["studio", ".arena"]]) {
      const box = await page.locator(stage).boundingBox();
      expect(box.height).toBeGreaterThan(245);
      expect(box.y + box.height, "stage fits the initial viewport").toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      const link = page.locator(route === "original" ? '.mode-nav a' : 'nav a[href="/"]');
      await expect(link).toBeInViewport();
      await page.screenshot({path:info.outputPath(route+"-"+width+".png")});
      await link.click();
    }
    await expect(page.locator("#primary-action")).toBeVisible();
  });
}

test("lightweight original preserves extinction, manual relight and demo history isolation", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.locator("#target-canvas")).toHaveAttribute("data-renderer-kind", "fallback");
  await page.locator("#demo-tilt").click();
  await expect(page.locator("#flame-state")).not.toHaveText("Пламя спокойно");
  await page.locator("#demo-out").click();
  await expect(page.locator(".fallback-flame")).toHaveClass(/is-out/);
  await page.locator("#display-mode").click();
  await expect(page.locator("#target-canvas")).toHaveAttribute("data-renderer-kind", "webgl");
  await page.locator("#reset").click();
  await expect(page.locator("#flame-state")).toHaveText("Пламя спокойно");
  await page.locator("#demo-out").click();
  await expect(page.locator("#flame-state")).toHaveText("Пламя погасло");
  await expect(page.locator("#flame-state")).toHaveText("Пламя спокойно");
  expect(await page.evaluate(()=>localStorage.getItem("martial-training-lab.attempts.v1"))).toBeNull();
});

test("language follows navigation in both directions", async ({page}) => {
  await page.goto("/");
  await page.locator("#original-language").selectOption("uz");
  await expect(page.getByRole("heading", {name:"Sham bilan mashq"})).toBeVisible();
  await page.locator(".mode-nav a").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uz");
  await page.locator("#locale").selectOption("en");
  await page.locator('nav a[href="/"]').click();
  await expect(page.getByRole("button", {name:"Start practice"})).toBeVisible();
});

test("both modes stop real fake-device tracks and workers on end and mode exit", async ({page}) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const media = navigator.mediaDevices;
    const acquire = media.getUserMedia.bind(media);
    const tracks = [], workers = new Set();
    media.getUserMedia = async (...args) => {
      const stream = await acquire(...args);
      tracks.push(...stream.getTracks());
      return stream;
    };
    window.Worker = class extends Worker {
      constructor(...args) { super(...args); workers.add(this); }
      terminate() { workers.delete(this); return super.terminate(); }
    };
    window.ownership = () => ({active: tracks.filter(t=>t.readyState==="live").length, workers: workers.size});
  });
  await page.goto("/");
  for (const [start, stop, leave] of [
    ["#primary-action","#stop-camera",".mode-nav a"],
    ["#camera","#camera",'nav a[href="/"]'],
  ]) {
    const active = {active:1, workers:1}, stopped = {active:0, workers:0};
    await page.locator(start).click();
    await expect.poll(()=>page.evaluate(()=>ownership())).toEqual(active);
    await page.locator(stop).click();
    await expect.poll(()=>page.evaluate(()=>ownership())).toEqual(stopped);
    await page.locator(start).click();
    await expect.poll(()=>page.evaluate(()=>ownership())).toEqual(active);
    await page.evaluate(()=>window.addEventListener("pagehide",()=>{
      sessionStorage.setItem("qa-exit",JSON.stringify(ownership()));
    }, {once:true}));
    await page.locator(leave).click();
    expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem("qa-exit")))).toEqual(stopped);
  }
});

test("pending permission resolved after hide cannot restart original practice", async ({page})=>{
  await page.goto("/");
  await page.evaluate(()=>{
    const media = navigator.mediaDevices, acquire = media.getUserMedia.bind(media);
    media.getUserMedia = async (constraints) => {
      const stream = await acquire(constraints);
      window.qaTrack = stream.getVideoTracks()[0];
      await new Promise(resolve=>{window.completePermission = resolve;});
      return stream;
    };
  });
  await page.locator("#primary-action").click();
  await page.waitForFunction(()=>typeof completePermission === "function");
  await page.evaluate(()=>{
    Object.defineProperty(document, "hidden", {value:true, configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    completePermission();
  });
  await expect.poll(()=>page.evaluate(()=>qaTrack.readyState)).toBe("ended");
  await expect(page.locator(".lab")).toHaveAttribute("data-live","off");
  await expect(page.locator("#primary-action")).toBeEnabled();
});

test("saved lightweight preference skips the 3D download on the next entry", async ({page}) => {
  await page.goto("/");
  await expect(page.locator("#target-canvas")).toHaveAttribute("data-renderer-kind","webgl");
  await page.locator("#display-mode").click();
  const paths = [];
  page.on("request",request => paths.push(new URL(request.url()).pathname));
  await page.reload({waitUntil:"networkidle"});
  await expect(page.locator("#target-canvas")).toHaveAttribute("data-renderer-kind","fallback");
  expect(paths.filter(path=>/candle-(target|renderer)/.test(path))).toEqual([]);
  await page.locator("#demo-out").click();
  await expect(page.locator(".fallback-flame")).toHaveClass(/is-out/);
});

test("studio keeps the flame response and clears labels when opening 3D mid-demo", async ({page}, info) => {
  await page.setViewportSize({width:390, height:844});
  await page.addInitScript(()=>{
    const gl = WebGL2RenderingContext.prototype;
    const originalLocation = gl.getUniformLocation, originalFloat = gl.uniform1f;
    const instability = new WeakSet();
    window.visualInstability = 0;
    gl.getUniformLocation = function(program, name) {
      const location = originalLocation.call(this, program, name);
      if (name === "uInstability" && location) instability.add(location);
      return location;
    };
    gl.uniform1f = function(location, value) {
      if (instability.has(location)) window.visualInstability = value;
      return originalFloat.call(this, location, value);
    };
  });
  await page.goto("/v4/");
  await page.locator("#demo").click();
  await page.locator("#slider").press("End");
  await expect.poll(()=>page.locator("#marker").evaluate(el=>el.style.left)).toBe("100%");
  await page.locator("#quality").click();
  await expect.poll(()=>page.evaluate(()=>window.visualInstability)).toBeGreaterThan(.22);
  const scene = await page.locator("#webgl").boundingBox();
  const header = await page.locator(".scene-head").boundingBox();
  const footer = await page.locator(".scene-foot").boundingBox();
  expect(scene.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(scene.y + scene.height).toBeLessThanOrEqual(footer.y + 1);
  await page.screenshot({path: info.outputPath("studio-3d-390.png")});
});
