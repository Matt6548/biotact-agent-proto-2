# BOSH · frame identity and worker-release experiment

This is a laboratory module based on V4.4 `af7d501f61a7578c6d44c7e695fb9d681b962ac4`.
Nothing in `src/` imports it. It does not change the shipped application, model,
thresholds, camera permissions, deployment or existing clock measurements.

## Problem and narrowly scoped hypothesis

The current `PoseTracker` attempts capture only at a video-frame callback. When
the combined preparation and worker service exceeds a 33⅓ ms source interval,
the next callback encounters a busy worker. The earliest further capture is the
following callback, around 66⅔ ms after the previous one. The unchanged
controller reproduces 975 replies in a deterministic 65-second experiment with
a 30 Hz source and 38 ms service. This is an event simulation, not Pose timing.

ASTRA's release-triggered attempt produced duplicates when the captured frame
was assumed to match an earlier callback's `mediaTime`. This lab instead takes
`new VideoFrame(video)` synchronously and retains its **own** timestamp. The
`ImageBitmap` is constructed from that immutable snapshot. A strictly increasing
snapshot timestamp is required, and a snapshot older than the latest known
notification is rejected. A newer snapshot keeps its actual identity.

Only the most recent notification is kept while busy. No VideoFrame or bitmap
is retained for a later worker release. There is no FIFO, polling timer or
second request. A fresh snapshot is taken at release if the 25 ms floor, rolling
30-post cap and notification freshness allow it. Images are closed after use,
on post failure, on cancellation and on obsolete async completion.

The media timestamp and application clock remain separate. For a snapshot that
matches a previously observed notification, the earlier notification time is
preserved as `timestampMs`. A release must not make that same frame appear
younger. For a newer snapshot, its capture operation is the first known
observation. Age is therefore an application observation age, not proven
sensor-to-photon latency. The source's camera clock is not mapped to wall time.

## Checks

Run the deterministic tests from the repository root.

```sh
node --test tests/bosh-v44-frame-source/*.test.mjs
```

The tests cover the original callback quantization, verified release, repeated
and mismatched frame metadata, snapshot identity during asynchronous bitmap
conversion, a stalled camera, the 180 ms pre-post guard, stop/restart generations,
post failure and disposal, and the cap under a 60 Hz source with a fast worker.
A result whose frame was first observed at 33 ms and returned at 300 ms keeps
age 267 ms. It is not rewritten as 150 ms at a release at 150 ms.

The verified scheduler returns 1710 replies in the same ideal 65-second
38 ms-service simulation, versus 975 for the current scheduler. Real decode,
copy, render, contention and inference costs are absent from those numbers.

For the real browser capture experiment, start Vite and the runner in the same
network environment. No camera is requested. `CANDLE_E2E_CHROMIUM_PATH` selects
an already installed browser when needed.

```sh
npm ci --no-audit --no-fund
./node_modules/.bin/vite --host 127.0.0.1 --port 4444 --strictPort
```

In a second terminal in that environment run the following.

```sh
node tests/bosh-v44-frame-source/run.mjs frame-identity.json
```

Each mode has a one-second warm-up and a requested 15-second observation. The
source is a synthetic 640×480 canvas captured at 30 Hz. A real worker reads the
bitmap and waits on a 38 ms timer. There is an 8 ms main-thread load every 33 ms.
This worker does not execute Pose, and the game is not rendered. Changing
`FRAME_LAB_ORDER`, `FRAME_LAB_DURATION_MS` or `FRAME_LAB_LOAD_MS` must be recorded.

A 24-bit frame marker is drawn in the source. The marker read from the
VideoFrame snapshot is compared to the marker read from the derived bitmap in
the worker, linked by the unmodified source timestamp. This checks frame-marker
identity across conversion and transfer. It is not a full image hash or a
human-movement test. Reports contain timings and integer identifiers only.

`captureIdentityPass` requires positive posts, active replies and verified pairs.
Every received reply, including warm-up, must match a recorded post. Duplicate
replies are rejected even if they would mask a missing reply for another post.
The balance is `posts = verifiedImagePairs + terminatingInFlight`, where the
last term must be zero or one. It is sampled from the controller's posted-work
state before stop; an unfinished bitmap preparation is not a posted request.
Replies arriving after stop fail verification. A failed verdict lists reasons.

The verdict also concerns duplicate timestamps, marker mismatches, overlap,
dimensions, rate bounds, errors and stopped streams. It does **not** accept
performance or motion recognition. Late replies are reported separately and
must still fail the application's existing age/quality gate. Source and runner
hashes are recorded to distinguish the local laboratory code from the base SHA.

The deterministic suite now has 19 passing tests, comprising the original 11
controller checks and eight verdict/accounting checks. The new negative checks
reject an empty run, unpaired or duplicate replies, missing accounting fields,
an invalid outstanding count, a broken balance and missing frame markers.

## Results on 14 December 2026

The [existing CI extraction](evidence/ci-quantization.json) confirms the two slow
V4.4 product runs. They delivered 15.696 and 15.491 replies/s. Their median
callback interval was 33.33 ms, median reply interval about 65.99 ms, and median
capture-to-reply age 38.00 and 39.755 ms. Busy callbacks were 926/1948 and 942/1949.
Both had zero seconds with at least 20 usable replies. These are the original
real-Pose CI results, not new model measurements by this experiment.

The historical [browser check](evidence/phase2-observation-clock.json) uses Chromium
156.0.8078.4 and Node 24.24.0. One sequential pair was run after the coordinator's
browser checks finished. The order was wake, then callback. The worker is the
synthetic 38 ms timer described above. Runtime fingerprints are in the JSON.

| Mode | Replies/s | Observation-to-reply p95 | Posts | Marker pairs checked | Duplicate timestamps / marker mismatches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Verified wake | 18.387 | 95.665 ms | 289 | 288 | 0 / 0 |
| Verified callback | 13.651 | 71.240 ms | 218 | 218 | 0 / 0 |

The wake run rejected three repeated snapshots. Neither run overlapped workers
or exceeded the post cap. Wake peak was 21 posts per rolling second, minimum
post gap 40.99 ms. No result exceeded 180 ms in this pair, and both streams were
stopped. One wake post had no reply when the fixed observation ended and the
worker was terminated. It was not included among verified marker pairs.

**historicalResultsBeforeVerdictHardening** applies to both saved browser JSONs.
Their bytes, numbers and embedded hashes are unchanged. They predate the
explicit all-reply accounting and cannot be assigned a passing verdict under
the new guard, because the required additional counters were not recorded.
After those runs, only `harness.mjs` reporting and `run.mjs` verification were
updated, and `verdict.mjs` was added. `verified-tracker.mjs` capture logic and
`delay-worker.js` remain unchanged. Current harness/runner hashes therefore
differ from the historical hashes. The stronger guard has unit-test evidence;
no new browser or model result is claimed for it.

This single pair supports the identity mechanism. It does not establish a
repeatable speed improvement, a 20 Hz pass, model accuracy or physical-device
readiness. The wake variant's observation age was higher in this pair. The JSON
field `captureToReplyP95Ms` retains the runner's original name; after the age
correction it uses the earlier known observation when the snapshot matches a
retained notification, as explained above.

The [preliminary run](evidence/phase1-capture-clock.json) is also preserved. It ran
alongside the coordinator's E2E tests, callback then wake, and observed 9.102 and
15.709 replies/s. That earlier prototype started age at the snapshot operation
even for an already known frame. Its ages are not the corrected observation-age
measurement, and its load and clock differ from the final pair. It is retained
as an exploratory result, not pooled with the final results or used to select a
best speed. The [event simulation](evidence/simulation.json) is separate again.

## Remaining work before any product adoption

- Run the actual local Pose worker and real game on the same input under a
  controlled comparison, then check target and negative movement controls.
- Verify camera media timestamps and observation clocks on the supported
  physical devices. The experiment currently requires VideoFrame and rVFC.
- Check compatibility or retain the old callback path where these APIs are
  unavailable. No fallback or capability-dependent product change is proposed
  by this module.
- Measure capture/transfer cost and total observation-to-result age. Higher
  delivery counts alone do not prove that the received pose is usable.

## Primary API references

- [W3C WebCodecs · VideoFrame constructors](https://www.w3.org/TR/webcodecs/#videoframe-constructors)
  describes snapshot construction from the video element's current playback
  frame. No timestamp override is supplied in this experiment.
- [W3C WebCodecs · presentation timestamps](https://www.w3.org/TR/webcodecs/#presentation-timestamp)
  distinguishes a media timeline from wall-clock time.
- [MDN · requestVideoFrameCallback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)
  documents callback metadata and the possible delay between composition and
  the main-thread callback.

The W3C document read for this work is the Working Draft dated 19 November 2026.
These API references motivate the mechanism. The empirical checks above remain
necessary for its implementation and any later integration.
