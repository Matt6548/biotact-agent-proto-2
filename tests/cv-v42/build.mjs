// Identical QA hooks in the two temporary Vite builds. No test route in dist.
import { build } from "vite";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const base = resolve(process.env.CV_BASE);
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], {cwd: base}).toString().trim(),
  "2c77a8e262d88d11e18ba084116980cb6b7da65e");
for (const root of [base, process.cwd()]) {
  const seen = new Set();
  await build({
    root, logLevel: "error", build: { outDir: resolve(root, "test-results/cv42-build"), emptyOutDir: true },
    plugins: [{
      name: "local-measurement-only", enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/render/candle-renderer.js")) {
          seen.add("renderer");
          const submit = "this.renderer.render(this.scene, this.camera);";
          assert.equal(code.split(submit).length,3);
          return code.replaceAll(submit, submit+"\nglobalThis.q?.submits.push(performance.now());");
        }
        if (id.endsWith("/src/features/free-practice.js")) {
          seen.add("engine");
          return code + "\nglobalThis.cvClasses = {PoseTracker, FreePracticeEngine};";
        }
        if (id.endsWith("/src/vision/pose-tracker.js")) {
          seen.add("tracker");
          // Original camera does not pass either option. Preserve explicit options.
          return code.replace("alignFramePacing = false", 'alignFramePacing = globalThis.cvMode === "phase"')
            .replace("guardPoseResults = false", 'guardPoseResults = globalThis.cvMode === "fresh"');
        }
      },
    }],
  });
  assert.equal(seen.size, 3);
}
