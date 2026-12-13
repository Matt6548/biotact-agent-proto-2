import { PoseTracker } from '../../src/vision/pose-tracker.js'
let now = 0, callback
globalThis.HTMLMediaElement = { HAVE_CURRENT_DATA: 2 }
globalThis.HTMLVideoElement = class {
  requestVideoFrameCallback(fn) { callback = fn }
}
globalThis.createImageBitmap = async () => ({ close() {} })
globalThis.performance = { now: () => now }
for (const hz of [29.97, 30, 30.03]) {
  for (const delay of [5, 24, 34]) {
    let seed = 12345, sent = 0, idleEarly = 0, busyDue = 0, busyEarly = 0, until = 0
    const video = Object.assign(new HTMLVideoElement(), { readyState: 4 })
    const tr = new PoseTracker({ video })
    const worker = { postMessage() { sent += 1; until = now + delay } }
    Object.assign(tr, { running: true, modelReady: true, worker })
    tr.scheduleFrame()
    const n = Math.floor(65 * hz)
    for (let i = 0; i < n; i++) {
      seed = (1664525 * seed + 1013904223) >>> 0
      now = Math.round((1000 + i * 1000 / hz) / 0.005) * 0.005 + 0.15 * seed / 2**32
      if (now >= until) tr.frameBusy = false
      const due = now - tr.lastSentAt >= tr.minFrameIntervalMs
      if (!due && !tr.frameBusy) idleEarly++
      else if (!due && tr.frameBusy) busyEarly++
      else if (due && tr.frameBusy) busyDue++
      await callback()
    }
    if (sent + idleEarly + busyDue + busyEarly !== n) throw Error('unclassified')
    console.log({ hz, delay, n, sent, idleEarly, busyDue, busyEarly, rate: (sent/65).toFixed(3) })
  }
}
