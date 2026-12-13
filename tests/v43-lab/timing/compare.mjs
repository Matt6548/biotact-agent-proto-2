import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
const [control,diagnostic,source,bounded] = ['control','diagnostic','source','bounded'].map(name =>
  JSON.parse(readFileSync(out+'/'+name+'/matched.json','utf8'))[0]);
function difference(a,b) {
  return {
    deltaHz:b.hz-a.hz,
    deltaAgeP95Ms:b.age.p95-a.age.p95,
    deltaBitmapP95Ms:b.timing.p95.bitmap-a.timing.p95.bitmap,
    deltaModelP95Ms:b.timing.p95.model-a.timing.p95.model,
    deltaReadyHz:b.readyHz-a.readyHz,
    deltaDetectionFraction:b.detected/b.results-a.detected/a.results,
    deltaUsefulSeconds:b.timing.useful-a.timing.useful,
    deltaCallbackHz:1000*(b.callbacks/b.activeMs-a.callbacks/a.activeMs),
  };
}
const result = {
  diagnostics: difference(control,diagnostic),
  sourceVsDiagnostic: difference(diagnostic,source),
  boundedVsSource: difference(source,bounded),
  eligibleForComparison:[control,diagnostic,source,bounded].every(r => r.safetyPass && r.timingPass),
  everyRunAt20:[control,diagnostic,source,bounded].every(r => r.cadencePass),
};
writeFileSync(out+'/contrast.json',JSON.stringify(result,null,2)+'\n');
console.log('V43_CONTRAST '+JSON.stringify(result));
