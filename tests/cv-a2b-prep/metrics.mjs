import {iou,validBox,shadowEvidence} from '../cv-a2-preflight/math.mjs';
import {HandForwardAnalyzer} from '../../src/vision/hand-forward-analyzer.js';
export function clip(box,width,height){
 if(!validBox(box)||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return null;
 const b=box.map((v,i)=>Math.max(0,Math.min(i%2?height:width,v)));return validBox(b)?b:null;
}
// Maximum cardinality bipartite match; no detection can satisfy two labels.
// Ties resolved by IoU then stable index. Ignore unobservable palms separately.
export function matchVisible(truth,detections){
 if(!Array.isArray(truth)||!Array.isArray(detections)||truth.some(t=>!t||typeof t.observable!=='boolean'||(t.observable&&!validBox(t.box)))||detections.some(b=>!validBox(b)))throw Error('invalid annotation/detection');
 const labels=truth.filter(t=>t.observable);
 const assigned=Array(detections.length).fill(-1);
 const edges=labels.map(t=>detections.map((b,i)=>({i,overlap:iou(t.box,b)})).filter(v=>v.overlap>=.5).sort((a,b)=>b.overlap-a.overlap||a.i-b.i));
 function visit(k,seen){for(const {i} of edges[k]){if(seen.has(i))continue;seen.add(i);if(assigned[i]===-1||visit(assigned[i],seen)){assigned[i]=k;return true;}}return false;}
 for(let k=0;k<labels.length;k++)visit(k,new Set());
 const matched=assigned.filter(x=>x>=0).length;
 return {observable:labels.length,unobservable:truth.length-labels.length,matched,allDistinct:labels.length>=2&&matched===labels.length,falseDetections:detections.length-matched};
}
export function compareTensor(a,b,{atol=.001,rtol=.001}={}){
 if(a.length!==b.length||!a.length)throw Error('shape mismatch');
 let failures=0,maxAbs=0;
 for(let i=0;i<a.length;i++){
  if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))throw Error('nonfinite tensor');
  const d=Math.abs(a[i]-b[i]);maxAbs=Math.max(maxAbs,d);
  if(d>atol+rtol*Math.abs(a[i]))failures++;
 }
 return {n:a.length,failures,maxAbs,pass:failures===0};
}
// Offline shadow only: evidence must clear EVERY observation, not only output.
// Preserve exact existing analyzer reject semantics (cooldown and ambiguity).
export class ContinuousShadow {
 constructor(){this.analyzer=new HandForwardAnalyzer();this.session=null;this.lastFrame=null;}
 feed({primary,probe,now,hands,fps}){
  if(!primary||!Number.isSafeInteger(primary.session)||!Number.isSafeInteger(primary.frame)||!Number.isFinite(primary.captureMs))return this.analyzer.reject('tracking-gap');
  if(this.session!==primary.session){this.analyzer.resetMotionState();this.session=primary.session;this.lastFrame=null;}
  const sequential=this.lastFrame===null||primary.frame===this.lastFrame+1;
  this.lastFrame=primary.frame;
  const e=shadowEvidence({primary,probe,now});
  // Known primary ambiguity enters the original analyzer's recovery mechanism.
  if(Array.isArray(hands)&&hands.length>1)return this.analyzer.analyze({hands,timestampMs:primary.captureMs,fps});
  if(!sequential||e!=='one-consistent'||!Array.isArray(hands)||hands.length!==1)return this.analyzer.reject('ambiguous-hands');
  return this.analyzer.analyze({hands,timestampMs:primary.captureMs,fps});
 }
}
export function decide(reports){
 if(!Array.isArray(reports)||reports.length!==3||new Set(reports.map(r=>r.edge)).size!==3||reports.some(r=>![320,480,640].includes(r.edge)))return 'HOLD_INCOMPLETE';
 if(reports.some(r=>!r.complete||!r.parityPass||!r.privacyPass||!r.labelsFrozen||r.hiddenObservable!==22||!Number.isInteger(r.hiddenDistinct)||r.hiddenDistinct<0||r.hiddenDistinct>22||!Number.isInteger(r.normalPass)||!Number.isInteger(r.smallPass)||!Number.isInteger(r.hiddenEvents)||!Number.isInteger(r.hiddenPreviews)))return 'HOLD_INCOMPLETE_OR_PARITY';
 if(reports.some(r=>r.hiddenDistinct<21||r.hiddenEvents!==0||r.hiddenPreviews!==0||r.normalPass!==3||r.smallPass!==3))return 'REJECT_A2_FIXED_GATE';
 if(reports.some(r=>!r.costMeasured||!Number.isFinite(r.probeP90Ms)||r.probeP90Ms<0))return 'HOLD_COST';
 // Probe p90 is a standalone screen only, not measured combined overhead.
 if(reports.some(r=>r.probeP90Ms>15))return 'HOLD_COST';
 return 'CANDIDATE_FOR_BOSH_REVIEW_NOT_INTEGRATION';
}
