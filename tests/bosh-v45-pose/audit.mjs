import {visibilityStats} from './visibility.mjs';
import {writeFileSync} from 'node:fs';
import {partition} from '../v44-lab/timing/quality.mjs';
import {motion} from '../v43-lab/timing/analyze.mjs';
import {checkTransport} from './checks.mjs';
function stats(values) {
  const a=values.filter(Number.isFinite).sort((a,b)=>a-b);
  const pct=q=>a.length ? +a[Math.ceil(a.length*q)-1].toFixed(3) : null;
  return {n:a.length,median:pct(.5),p95:pct(.95),max:pct(1)};
}
const fresh=r=>r.detected && r.ready && r.age>=0 && r.age<=180;
export function audit({raw,report:r,out,activeStart:start,activeEnd:end,recoveryStart,recoveryEnd}) {
  const a=raw.results.filter(x=>x.t>=start && x.t<end);
  const transport=checkTransport(raw,a);
  const replay=raw.marked ? [] : motion(a,start);
  const {bins,categories,overlaps,admitted,longest,tail}=partition(a,start,r.seconds);
  const recovered=raw.results.find(x=>x.sourcePhase==='recovery' && x.t>=recoveryStart && x.t<recoveryEnd && fresh(x));
  const posts=new Map(raw.posts.map(x=>[x.stamp,x]));
  const times={age:stats(a.map(x=>x.age)), gap:stats(a.slice(1).map((x,i)=>x.t-a[i].t)),
    prepare:stats(a.map(x=>posts.get(x.stamp)?.post-x.stamp)),
    toWorker:stats(a.map(x=>x.workerStart-posts.get(x.stamp)?.post)),
    inference:stats(a.map(x=>x.inference)),fromWorker:stats(a.map(x=>x.t-x.workerEnd)),
    bitmap:stats(raw.bitmaps.filter(x=>x.t>=start && x.t<end).map(x=>x.ms))};
  const visibility=visibilityStats(a);
  const verified=visibility.unknown+visibility.masks.reduce((s,n)=>s+n,0)===a.length &&
    visibility.usable<=admitted && raw.results.every(x=>x.passed===x.ready && x.passed===(x.gates.length===0) &&
    Number.isFinite(x.live) && Number.isFinite(x.age) && x.age>=0 &&
    (x.gates.includes('no-pose') || (x.age>180)===x.gates.includes('stale-frame'))) &&
    a.length===bins.reduce((s,b)=>s+b.n,0)+tail && (categories.pass??0)===r.secondsReadyAt20 &&
    admitted===r.readyResults && Object.values(times).every(x=>x.n>0 && Number.isFinite(x.p95));
  const scoreEvents=raw.results.filter(x=>x.confirmed).length;
  const checked=transport.pass && verified && !scoreEvents && r.safetyPass && r.detected>0;
  r.labPass=checked && (raw.marked || (r.cadencePass && replay.every(x=>x.pass)));
  const sum=k=>replay.reduce((s,x)=>s+x[k],0);
  const row={arm:raw.arm,marked:raw.marked,seconds:r.seconds,activeMs:r.activeMs,browser:r.browser,
    fixture:r.fixture,delegate:r.delegate,activePixels:r.activePixels,hz:r.hz,readyHz:r.readyHz,
    results:a.length,detected:r.detected,late:r.late,secondsAt20:r.secondsAt20,useful:r.secondsReadyAt20,
    categories,overlaps,longest,tail,times,visibility,verified,safe:r.safetyPass,scoreEvents,transport,
    stop:r.tracksEnded && r.terminated===1 && !r.lateAfterStop,external:r.external.length+r.attempts.length,
    detectionRecoveryMs:r.recoveryMs,usableRecoveryMs:recovered?recovered.t-recoveryStart:null,
    replay:raw.marked ? null : {matched:sum('matched'),missed:sum('missed'),extra:sum('extra'),
      firstMs:replay[0].firstMs,pass:replay.every(x=>x.pass)},cadence:r.cadencePass,pass:r.labPass};
  writeFileSync(out+'/summary.json',JSON.stringify(row,null,2)+'\n');
  writeFileSync(out+'/samples.json',JSON.stringify({start,end,bins,replay,
    fields:['reply','observed','fps','age','ready','reasons','inference','sourceUs','mask','posture'],
    values:a.map(x=>[x.t,x.stamp,x.live,x.age,x.ready,x.gates,x.inference,x.frameProbe.sourceUs??null,x.mask,x.posture])}));
  console.log('V45_POSE '+JSON.stringify(row));
}
