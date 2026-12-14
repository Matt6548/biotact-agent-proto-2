# Historical evidence

`historicalResultsBeforeVerdictHardening = true` applies to
`phase1-capture-clock.json` and `phase2-observation-clock.json`.

These files preserve the actual runs, including the numbers and source hashes
recorded then. Neither file contains the newly required all-reply accounting or
an observed terminating-in-flight count. They are not claimed to pass the new
verdict. The strengthened guard was tested separately by unit tests.

After the runs, `harness.mjs` reporting and `run.mjs` validation changed and
`verdict.mjs` was added. Capture logic in `verified-tracker.mjs` and the artificial
worker in `delay-worker.js` did not change.

The historical JSON file SHA-256 values are preserved.

| File | SHA-256 |
| --- | --- |
| phase1-capture-clock.json | 982f32fc2eb5082dbd9019a86619aa0ae350da2a6d2a533c17f3830346008bf2 |
| phase2-observation-clock.json | db6f7d3cc89ec667369ba5055c39c2c01dc6677f53943145d4c15b10a77f45f8 |
