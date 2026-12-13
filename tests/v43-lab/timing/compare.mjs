import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
const [control,diagnostic,source] = ['control','diagnostic','source'].map(name =>
  JSON.parse(readFileSync(out+'/'+name+'/matched.json','utf8'))[0]);
function difference(a,b) {
  return {
    deltaHz:b.hz-a.hz,
    deltaAgeP95Ms:b.age.p95-a.age.p95,
    deltaUsefulSeconds:b.timing.useful-a.timing.useful,
    deltaCallbackHz:1000*(b.callbacks/b.activeMs-a.callbacks/a.activeMs),
  };
}
const result = {
  diagnostics: difference(control,diagnostic),
  sourceVsDiagnostic: difference(diagnostic,source),
  eligibleForComparison:[control,diagnostic,source].every(r => r.safetyPass && r.timingPass),
  everyRunAt20:[control,diagnostic,source].every(r => r.cadencePass),
};
writeFileSync(out+'/contrast.json',JSON.stringify(result,null,2)+'\n');
console.log('V43_CONTRAST '+JSON.stringify(result));
