import {strict as assert} from 'node:assert';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
const [out,block]=process.argv.slice(2);
const arms=['original','callback','wake'];
let profile;
function row(key) {
  const v=JSON.parse(readFileSync(join(out,key,'summary.json'),'utf8'));
  const marked=key.startsWith('check-');
  assert.equal(v.arm,key.replace(/^check-/,''));
  assert.equal(v.marked,marked);
  assert.equal(v.seconds,marked ? 6 : 65);
  assert.ok(v.activeMs>=v.seconds*1000 && v.detected>0);
  const conditions={fixture:v.fixture,browser:v.browser,delegate:v.delegate,activePixels:v.activePixels};
  profile??=conditions;
  assert.deepEqual(conditions,profile);
  return v;
}
const proof=['check-callback','check-wake'].map(row);
const rows=Object.fromEntries(arms.map(arm=>[arm,row(arm)]));
const integrity=proof.every(x=>x.pass && x.transport.proof?.pass) &&
  Object.values(rows).every(x=>x.verified && x.safe && x.transport.pass && x.stop && !x.scoreEvents);
const delta=(after,before)=>Object.fromEntries(['hz','readyHz','useful','ageP95','missed','extra'].map(k=>{
  const get=x=>k==='ageP95'? x.times.age.p95 : x[k]??x.replay[k];
  return [k,+(get(rows[after])-get(rows[before])).toFixed(3)];
}));
const summary={block,profile,integrity,passes:Object.fromEntries(arms.map(k=>[k,rows[k].pass])),
  callbackVsOriginal:delta('callback','original'),wakeVsCallback:delta('wake','callback'),wakeVsOriginal:delta('wake','original')};
writeFileSync(join(out,'pairs.json'),JSON.stringify({summary,proof,rows},null,2)+'\n');
console.log('V45_PAIRS '+JSON.stringify(summary));
if (!integrity || !Object.values(rows).every(x=>x.pass)) process.exitCode=1;
