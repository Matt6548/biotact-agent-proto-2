export const summary = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const at = (q) =>
    sorted.length ? +sorted[Math.ceil(sorted.length * q) - 1].toFixed(2) : null;
  return { n: sorted.length, p50: at(0.5), p90: at(0.9) };
};
export async function measureView(page, cdp) {
  const times = await page.evaluate(async () => {
    const stamps = [];
    while (stamps.length < 41)
      stamps.push(await new Promise(requestAnimationFrame));
    return stamps.slice(1).map((s, i) => s - stamps[i]);
  });
  return {
    rafIntervalMs: summary(times),
    mainIsolateUsedHeapBytes: (await cdp.send("Runtime.getHeapUsage")).usedSize,
  };
}

export async function installFixtureCamera(page, fixture, streamHz) {
  await page.evaluate(
    async ({ data, rate }) => {
      const image = new Image();
      image.src = "data:image/jpeg;base64," + data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const g = canvas.getContext("2d");
      const scale = Math.min(
        canvas.width / image.width,
        canvas.height / image.height,
      );
      window.labPhase = "warmup";
      window.labCounts = {};
      const workerClass = window.Worker;
      window.Worker = class extends workerClass {
        constructor(...args) {
          super(...args);
          this.addEventListener("message", ({ data: d }) => {
            if (d.type !== "result") return;
            const now = performance.now(),
              k = window.labPhase;
            const a = (window.labCounts[k] ??= {
              seen: 0,
              detected: 0,
              first: now,
              last: now,
              ms: [],
              totalMs: [],
            });
            a.seen++;
            a.detected += Number(d.landmarks?.length === 33);
            a.last = now;
            a.ms.push(d.inferenceMs);
            a.totalMs.push(now - d.timestampMs);
          });
        }
      };
      const draw = () => {
        g.fillStyle = "#222";
        g.fillRect(0, 0, 640, 480);
        if (!window.labPhase.startsWith("blank")) {
          const w = image.width * scale,
            h = image.height * scale;
          g.drawImage(image, (640 - w) / 2, (480 - h) / 2, w, h);
        }
      };
      draw();
      navigator.mediaDevices.getUserMedia = async () => {
        const stream = canvas.captureStream(rate);
        window.labInterval = setInterval(draw, 1000 / rate);
        return stream;
      };
    },
    { data: fixture.toString("base64"), rate: streamHz },
  );
}
