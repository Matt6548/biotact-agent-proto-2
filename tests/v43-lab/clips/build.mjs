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
      const old = "const due = this.alignFramePacing";
      assert.equal(code.split(old).length,2);
      return "import {SourceGate} from '../../tests/v43-lab/timing/gate.mjs';\n"+
        code.replace("this.video = video;", "this.video = video; if (window.bySource) this.gate = new SourceGate();")
          .replace("const callback = async () =>","const callback = async (_,meta) =>")
          .replace(old,"const due = this.gate ? this.gate.due(meta.mediaTime*1000,now) : this.alignFramePacing")
          .replace("timestampMs: now }, [bitmap]);","timestampMs: now }, [bitmap]); this.gate?.sent(performance.now());");
    },
  }],
});
assert.equal(patched.size,2);
