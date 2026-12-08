import { test, expect } from "@playwright/test";

const key = "svecha.studio.sessions.v1";

for (const [width, locale, title] of [
  [1440, "ru", "Студия движения"],
  [390, "uz", "Harakat studiyasi"],
  [320, "en", "Movement studio"],
]) {
  test(
    "studio fits " + width + "px and localizes the full session",
    async ({ page }, info) => {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      const paths = [];
      page.on("request", (r) => paths.push(new URL(r.url()).pathname));
      await page.goto("/v4/");
      await page.locator("#locale").selectOption(locale);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("#clear")).toBeDisabled();
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: info.outputPath("studio-" + width + ".png"),
        fullPage: true,
      });
      await page.locator('[value="route"]').check();
      await page.locator("#demo").click();
      const slider = page.locator("#slider");
      await expect(slider).toBeFocused();
      await slider.press("Home");
      await expect(page.locator("#cue")).toHaveText(
        { ru: "Центр", uz: "Markaz", en: "Centre" }[locale],
        { timeout: 6000 },
      );
      await expect(page.locator("#sets")).toContainText("1");
      await expect(page.locator("#camera")).toBeDisabled();
      await page.locator("#demo").click();
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      expect(
        await page.evaluate((k) => localStorage.getItem(k), key),
      ).toBeNull();
      expect(
        paths.filter((p) =>
          /candle-renderer|worker-|vision_bundle|wasm|\.task$/.test(p),
        ),
      ).toEqual([]);
    },
  );
}

test("opt-in 3D and lost context return to the working lightweight candle", async ({
  page,
}) => {
  await page.goto("/v4/");
  await page.locator("#quality").click();
  await expect(page.locator("#webgl canvas")).toBeVisible();
  const stats = await page
    .locator("#webgl canvas")
    .evaluate((c) => c.candleRenderStats());
  expect(stats.drawCalls).toBeLessThanOrEqual(22);
  await page
    .locator("#webgl canvas")
    .evaluate((c) =>
      c.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(),
    );
  await expect(page.locator("#sim")).toBeVisible();
  await expect(page.locator("#webgl canvas")).toHaveCount(0);
  await page.locator("#demo").click();
  await expect(page.locator("#slider")).toBeVisible();
});

test("reduced motion, storage denial and camera refusal leave a keyboard demo", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw Error("storage disabled");
      },
    });
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("blocked", "NotAllowedError");
    };
  });
  await page.goto("/v4/");
  await expect(page.locator("#quality")).toBeDisabled();
  await page.locator("#camera").click();
  await expect(page.locator("#scene-state")).toContainText(
    "Доступ к камере закрыт",
  );
  await page.locator("#demo").click();
  await page.locator("#slider").press("End");
  await expect(page.locator("#marker")).toHaveCSS("left", /./);
  await expect
    .poll(() => page.locator("#marker").evaluate((n) => n.style.left))
    .toBe("100%");
});

test("real local Pose worker on a fake camera releases its tracks and makes no external requests", async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  const external = [];
  context.on("request", (r) => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && u.origin !== "http://127.0.0.1:4173")
      external.push(u.origin);
  });
  await page.goto("/v4/");
  await page.locator("#camera").click();
  await page.locator("#preview summary").click();
  await expect(page.locator("#metrics")).toContainText(/CPU.*ms/, {
    timeout: 30000,
  });
  await page.evaluate(() => {
    window.testTracks = document.querySelector("video").srcObject.getTracks();
  });
  await page.locator("#camera").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.testTracks.every((t) => t.readyState === "ended") &&
          !document.querySelector("video").srcObject,
      ),
    )
    .toBe(true);
  expect(external).toEqual([]);
});

test("late camera permission after cancellation releases the granted stream", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = (opts) =>
      new Promise((resolve) => {
        window.approveLater = async () => {
          const stream = await original(opts);
          window.oldTracks = stream.getTracks();
          resolve(stream);
        };
      });
  });
  await page.goto("/v4/");
  await page.locator("#camera").click();
  await page.locator("#camera").click();
  await page.evaluate(() => window.approveLater());
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.oldTracks.every((t) => t.readyState === "ended"),
      ),
    )
    .toBe(true);
  await expect(page.locator("#scene-state")).toHaveText("Занятие остановлено");
});

test("labelled synthetic frames exercise capture, local history and explicit deletion", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Deterministic integration fixture. Exercise the real tracker and UI without claiming model accuracy.
    window.Worker = class {
      postMessage(msg) {
        if (msg.type === "frame") {
          msg.bitmap.close();
          return;
        }
        if (msg.type !== "init") return;
        this.onmessage({
          data: { type: "ready", mode: "pose", delegate: "CPU" },
        });
        const pts = Array.from({ length: 33 }, () => ({
          x: 0.5,
          y: 0.5,
          z: 0,
          visibility: 0.99,
        }));
        pts[11].x = pts[15].x = 0.4;
        pts[12].x = pts[16].x = 0.6;
        this.timer = setInterval(
          () =>
            this.onmessage({
              data: {
                type: "result",
                landmarks: pts,
                worldLandmarks: pts,
                timestampMs: performance.now(),
                inferenceMs: 0,
              },
            }),
          25,
        );
      }
      terminate() {
        clearInterval(this.timer);
      }
    };
  });
  await page.goto("/v4/");
  await page.locator('[value="steady"]').check();
  await page.locator("#camera").click();
  await expect(page.locator("#sets")).toHaveText(/^Удержания · 1\s+\//, {
    timeout: 8000,
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#scene-state")).toHaveText("Занятие остановлено");
  await page.reload();
  const [row] = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)),
    key,
  );
  expect(Object.keys(row).sort()).toEqual([
    "at",
    "completed",
    "mode",
    "seconds",
  ]);
  await expect(page.locator("#records li")).toHaveCount(1);
  await page.locator("#clear").click();
  await page.locator("#cancel").click();
  await expect(page.locator("#records li")).toHaveCount(1);
  await page.locator("#clear").click();
  await page.locator("#yes").click();
  await expect(page.locator("#records li")).toHaveCount(0);
});
