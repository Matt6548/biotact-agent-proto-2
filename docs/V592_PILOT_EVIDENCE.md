# SVECHA V5.9.2 — pilot evidence candidate

Base: PR #80, c81114dc892c1f7d5eaf4c5dc34f0dbbfa2066a8. Independent BOSH acceptance required.

## Scope

Publisher build at /arcade/ is unchanged in normal use: no pilot panel, camera, account, local data writes, or new network connections. Open /arcade/?pilot=1&lang=ru (also uz/en) to enable a separate optional test panel. Click Start to record. A replay while recording remains enabled starts another local run. Stop ends collection. Close the panel to return to the game. Export completed/stopped records via JSON, or erase with a confirmation.

Data is a bounded history of 60 summary rows in localStorage: UTC day, foreground duration, accepted pointer/keyboard attempts, input class, first visible response, first extinction, candles completed, and outcome. No identifiers, raw input, coordinates, or camera frames. No analytics SDK, network transport or user registration. Without working localStorage, results remain in memory until the page closes; download while available. Downloads are voluntary; the test operator must obtain consent before sharing. One browser's records do not represent unique people, market reach or population-level retention. D7 uses exact UTC calendar day first recorded run + 7 and remains unknown if not yet observable or truncated.

First response is an observational criterion, |virtual flame tilt| >= 0.08 or extinction, after an accepted input. It does not change the physics or recognition thresholds. Foreground elapsed time starts at explicit Start. Do not combine keyboard and pointer runs for a real-device gesture report; mark keyboard/synthetic inputs as controls. Count every enrolled participant in the study denominator, including abandoned sessions. The pilot screen's pointer KPI denominator is recorded pointer-only runs, not enrolled people.

## Verification
- Local Node: seven new pure-metric tests pass (including malformed data, cap, pause, response vs extinction, separate input classes, D7 and duplicate events).
- The local Chromium executable was unavailable: /usr/bin/chromium is a wrapper pointing to a missing /usr/lib/chromium/chromium. Browser suite not claimed as passed. New Playwright cases added for CI, preserving the prior scenarios.
- No production, Vercel alias, Pose thresholds, A2/A3/Hand, or transport changes. PR branch disables automatic Vercel deployment. BOSH to check the full suite and request a protected preview.
- Need actual physical HP and Redmi Note 9S. No device evidence yet.

## Next pilot
Select 20 consenting adults, one first-run result per person; keep browser reports separate and use an operator-coded roster offline (not part of the game). Test pointer/touch separately from camera sessions; do not present keyboard controls as actual recognition evidence. Target 16/20 participants with first visible response within 60 s unaided. Collect completion and day-seven return separately, using an observation window that has actually ended. Compare results by device class and input mode, then request feedback on licensing/integration cost from publishers. No commercial promises or fabricated traffic.

## First CI attempt and recovery hypothesis
CI run 51962137240 on b08b093b021fa2fb2c14c32f40b92feec359b8ce: 305/305 unit, 19/19 isolated lab contracts, build/runtime/security checks passed. Browser 73 passed, 1 failed (existing arcade rotation test, progress stayed 0 instead of 1), 2 skipped. Both new pilot cases passed. The resize listener formerly cancelled a normalized keyboard sweep as well as pointer samples; a late resize callback could cancel the sweep after keydown. Preserve keyboard sweeps on resize, still discard physical pointer samples and cancel both on blur/visibility. Add an explicit mid-sweep viewport regression. No expected result or numerical threshold changed. Rerun required. The initial negative result is retained at the original commit and workflow.
