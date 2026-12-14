// Contrasts are paired within this runner. Never pool or suppress a failed arm.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2], results = {}, passed = {};
let profile;
for(const name of ["base50", "source", "direction", "integrated"]) {
  const records = JSON.parse(readFileSync(join(out,name,"matched.json"),"utf8"));
  assert.equal(records.length,1);
  const [r] = records;
  assert.equal(r.timing.variant,name);
  assert.equal(r.seconds,65);
  const run = Object.fromEntries(["seconds","mode","rate","load","cap","browser","delegate",
    "fixture","graphicsGrade","activePixels"].map(key=>[key,r[key]]));
  profile ??= run;
  assert.deepEqual(run,profile);
  const count = key => r.timing.replay.reduce((sum,item)=>sum+item[key],0);
  results[name] = {
    hz:r.hz, secondsAt20:r.secondsAt20, usableHz:r.breakdown.usableHz,
    usefulSeconds:r.timing.useful, longest:r.breakdown.longest, ageP95Ms:r.age.p95,
    late:r.late, syntheticMissed:count("missed"), syntheticExtra:count("extra"),
    detectedRecoveryMs:r.recoveryMs, usableRecoveryMs:r.breakdown.usableRecoveryMs,
  };
  passed[name] = {safety:r.safetyPass, timing:r.timingPass, verified:r.breakdown.verified,
    cadence:r.cadencePass, synthetic:r.motionPass};
}
function delta(after,before) {
  return Object.fromEntries(Object.entries(results[after]).map(([key,value])=>{
    const ref=results[before][key];
    return [key, Number.isFinite(value) && Number.isFinite(ref) ? +(value-ref).toFixed(4) : null];
  }));
}
const summary = {profile,passed,
  sourceVsBase:delta("source","base50"), directionVsBase:delta("direction","base50"),
  integratedVsSource:delta("integrated","source"), integratedVsDirection:delta("integrated","direction"),
  integratedVsBase:delta("integrated","base50"),
};
writeFileSync(join(out,"contrast.json"),JSON.stringify({...summary,results},null,2)+"\n");
console.log("V44_CONTRAST "+JSON.stringify(summary));
