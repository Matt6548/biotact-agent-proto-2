// Run only under run.sh, never as part of the production build.
import {build} from "vite";
import assert from "node:assert/strict";
const seen = new Set();
const replace = (code, from, to) => {
  assert.equal(code.split(from).length,2,"Unexpected baseline change: "+from);
  return code.replace(from,to);
};
await build({
  logLevel:"error",build:{outDir:"test-results/clip44-build",emptyOutDir:true},
  plugins:[{
    name:"v44-public-motion", enforce:"pre",
    transform(code,id) {
      const frozen = id.includes("/test-results/clip44-base/");
      if (id.endsWith("/src/features/free-practice.js")) {
        const name = frozen ? "v43" : "v44";
        seen.add(name);
        return (frozen ? "" : "import '/test-results/clip44-base/src/features/free-practice.js';\n")
          +(frozen ? "" : "import {geometry,phaseProbe} from '/tests/v45-human/geometry.mjs'; import {armComparison} from '/tests/v45-human/relative.mjs'; window.geometry59={geometry,phaseProbe,armComparison};\n")
          +code+"\nwindow."+name+"={PoseTracker,FreePracticeEngine};";
      }
      if (!frozen) return;
      if (id.endsWith("/src/core/strike-detector.js")) {
        seen.add("probe");
        // Observe rejected releases too, without changing the old decision.
        return replace(code,"if (event.detected) {","this.lastProbe=event; if (event.detected) {");
      }
      if (!id.endsWith("/src/vision/pose-tracker.js")) return;
      seen.add("source");
      // Identical sampling rule to tests/v43-lab/clips/build.mjs, applied only to #50.
      code=replace(code,"this.video = video;", "this.video = video; if (window.bySource) this.gate = new SourceGate();");
      code=replace(code,"const callback = async () =>","const callback = async (_,meta) =>");
      code=replace(code,"const due = this.alignFramePacing","const due = this.gate ? this.gate.due(meta.mediaTime*1000,now) : this.alignFramePacing");
      code=replace(code,"timestampMs: now }, [bitmap]);","timestampMs: now }, [bitmap]); this.gate?.sent(performance.now());");
      return "import {SourceGate} from '../../tests/v43-lab/timing/gate.mjs';\n"+code;
    },
  }],
});
assert.equal(seen.size,4);
