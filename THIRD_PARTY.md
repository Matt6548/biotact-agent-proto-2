# Third-party components

## MediaPipe Tasks Vision
- Package: `@mediapipe/tasks-vision@0.10.35` (exact SDK and six WASM asset hashes checked at build time)
- Upstream: https://github.com/google-ai-edge/mediapipe
- License: Apache License 2.0
- Runtime use: on-device pose landmark inference in a Web Worker.

## MediaPipe Pose Landmarker Lite
- Source model: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- Model family: MediaPipe Pose Landmarker
- License basis: Apache 2.0 as identified on the [Lite model card](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) linked by the [Pose Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker).
- SHA-256 of the tested task file is `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`. The build rejects other bytes. The license ships at `third-party/LICENSE-MEDIAPIPE.txt`.
- The build records the downloaded model SHA-256 in `dist/models/pose_landmarker_lite.provenance.txt`.


## Experimental MediaPipe Hand Landmarker Full FP16 v1 (opt-in only)
- Source model: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- Hand-only SDK alias: `@mediapipe/hand-local` = `@mediapipe/tasks-vision@0.10.35` (Apache-2.0 declared by upstream npm package), pinned registry integrity. Separate matching local WASM directory; Pose now uses the same audited upstream version 0.10.35 via its canonical package name. Build checks known telemetry hostname and records SHA-256 of package bundle and WASM files. Field validation and complete artifact notices remain release gates.
- License basis: Google MediaPipe repository Apache 2.0; re-check bundled model terms before release.
- Expected bytes: 7,819,105; SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` (published independent provenance; the build verifies the downloaded bytes).
- Model is downloaded only by explicit `node scripts/prepare-hand-landmarker-assets.mjs` at build time, never from Google by a client. The runtime worker loads same-origin WASM/model, rejects external fetch/XHR and sends numeric landmarks to the local main thread.
- A single hand cannot establish a punch, physical force, depth, airflow or the identity of the person; this is an opt-in hand-approach experiment, not a proven fitness measurement.
- No external code, textures or video examples have been copied into the project. See `docs/CV_HAND_FORWARD_EXPERIMENT_20261123.md`.

## QA-only legacy negative control
- `@mediapipe/legacy-qa` is a devDependency alias pinned to 1.1.1, used only in isolated test builds. Legacy WASM is copied into QA outputs after their build, never into public/ or the default dist. No production import uses the legacy package.

## Privacy note
MediaPipe documentation current in 2026 states that task input data is processed on device, while Tasks APIs may send performance/utilization metrics to Google. This project therefore:
1. self-hosts the model and WASM assets,
2. dynamically imports the SDK only after installing a same-origin worker egress guard,
3. blocks cross-origin `fetch` and XHR from the pose worker,
4. sets production CSP `connect-src 'self'`.

See `docs/STAGE11_PRIVATE_RUNTIME.md`.

## Adaptive tracking render budget
- Upstream: https://github.com/damiansire/web-ar-hand-tracking/blob/af0cbcf94dbcf8e07b6da593d3ff04a7459f2c58/src/domain/perf-governor.ts
- Copyright (c) 2026 Damián Sire, MIT. Full notice: `licenses/web-ar-hand-tracking-MIT.txt`.
- Adapted tier/hysteresis concept to actual hand-result cadence, elapsed-time thresholds, resolution and frame caps; no new dependency or upstream application imported.

## V4 studio
The optional 3D view uses the existing Three.js 0.186.1 renderer. The built application ships the exact MIT text from the locked npm package in `third-party/THREE-MIT.txt` and the existing adaptive render budget notice in `third-party/web-ar-hand-tracking-MIT.txt`. The lightweight candle is original CSS. V4 adds no third-party model, font, image, CDN or runtime dependency.

## Courtyard short
- Anime.js 4.5.0, MIT, https://github.com/juliangarnier/anime. Only its
  easing function is used in the short. See `third-party/ANIME-MIT.txt`.
- Canvas figures, scenery, music, flame paths and Blender candle renders
  are original project assets. No remote models, video or fonts are loaded.
