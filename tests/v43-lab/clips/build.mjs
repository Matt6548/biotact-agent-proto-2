// Private loopback build only. Expose existing classes to the fixture, never to dist/.
import { build } from "vite";
import assert from "node:assert/strict";
const patched = new Set();
await build({
  logLevel: "error", build:{outDir:"test-results/v43-clips",emptyOutDir:true},
  plugins:[{
    name:"v43-motion-only", enforce:"pre",
    transform(code,id) {
      if(id.endsWith("/src/features/free-practice.js")){
        patched.add("engine");
        return code+"\nwindow.cvClasses={PoseTracker,FreePracticeEngine};";
      }
      if (!id.endsWith("/src/vision/pose-tracker.js")) return;
      patched.add("tracker");
      const old = "sourcePacing = false";
      assert.equal(code.split(old).length,2);
      return code.replace(old,"sourcePacing = !!window.bySource");
    },
  }],
});
assert.equal(patched.size,2);
