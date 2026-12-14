let busy = false;
const canvas = new OffscreenCanvas(1, 1);
const ctx = canvas.getContext('2d', { willReadFrequently: true });
self.onmessage = ({ data }) => {
  if (data.type === 'init') {
    self.postMessage({ type: 'ready', delegate: 'SIMULATED-38MS', mode: 'pose' });
    return;
  }
  if (data.type !== 'frame') return;
  const started = performance.now();
  const overlap = busy;
  busy = true;
  const width = data.bitmap.width, height = data.bitmap.height;
  ctx.drawImage(data.bitmap, 0, 0, 1, 1, 0, 0, 1, 1);
  const rgba = ctx.getImageData(0, 0, 1, 1).data;
  const pixel = rgba[0] | (rgba[1] << 8) | (rgba[2] << 16);
  data.bitmap.close();
  setTimeout(() => {
    busy = false;
    self.postMessage({ type: 'result', timestampMs: data.timestampMs,
      inferenceMs: performance.now() - started, landmarks: null, worldLandmarks: null,
      frameProbe: { sourceUs: data.sourceTimestampUs, pixel, overlap, width, height } });
  }, 38);
};
