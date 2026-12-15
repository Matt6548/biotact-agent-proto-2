// Every posted frame needs exactly one matching reply, except a single request
// actually in flight at stop. No pixel identity claim for an unmarked stream.
import {summarizeFramePairs,frameIdentityVerdict} from '../bosh-v44-frame-source/verdict.mjs';
export function checkTransport(raw, active) {
  const {posts,results,verified,captures,terminating,receiptsAtStop,marked,arm}=raw;
  const sent=captures.filter(x=>x.kind==='sent');
  const times=verified ? sent.map(x=>x.postAt) : posts.map(x=>x.post);
  const peak=times.reduce((n,t)=>Math.max(n,times.filter(s=>s<=t && s>t-1000).length),0);
  const minGap=times.slice(1).reduce((a,t,i)=>Math.min(a,t-times[i]),Infinity);
  const stampErrors=results.filter((r,i)=>r.stamp!==posts[i]?.stamp || !Number.isFinite(r.stamp) ||
    r.stamp!==r.seenStamp || (i && r.stamp<=results[i-1].stamp) ||
    (verified && r.frameProbe.sourceUs!==posts[i]?.sourceUs)).length;
  const dimensionsMatch=results.every(x=>x.frameProbe.width===640 && x.frameProbe.height===480);
  const missingOrWrongSource=verified ? sent.filter((c,i)=>!Number.isSafeInteger(c.sourceUs) ||
    c.sourceUs<0 || c.sourceUs!==posts[i]?.sourceUs || c.timestampMs!==posts[i]?.stamp ||
    (i>0 && c.sourceUs<=sent[i-1].sourceUs) ||
    c.timestampMs!==(Math.abs(c.sourceUs-c.notifiedMediaUs)<=1 ? c.notifiedAt : c.captureAt) ||
    c.postAt<c.timestampMs || c.postAt-c.timestampMs>180).length : null;
  const errors=[];
  if(verified!==(arm!=='original')) errors.push('unexpected-fallback');
  if(verified && arm==='wake' && !sent.some(x=>x.trigger==='release')) errors.push('wake-not-exercised');
  if(!active.length || !posts.length || !results.length) errors.push('empty');
  if(![0,1].includes(terminating) || posts.length!==results.length+terminating ||
    receiptsAtStop!==results.length || stampErrors || raw.maxPending!==1) errors.push('accounting');
  if(!dimensionsMatch || raw.bitmaps.length<posts.length || raw.bitmaps.some(x=>x.w!==640||x.h!==480)) errors.push('dimensions');
  if(verified && (sent.length!==posts.length || missingOrWrongSource)) errors.push('source');
  if(verified && (peak>30 || !(minGap>=25))) errors.push('rate-limit');
  let proof=null;
  if(marked) {
    const pairs=summarizeFramePairs(captures,results);
    const row={...pairs,mode:arm,replies:active.length,terminatingInFlight:terminating,
      repliesAfterStop:results.length-receiptsAtStop,overlap:raw.maxPending-1,dimensionsMatch,
      peakPostsInRollingSecond:peak,minPostGapMs:minGap,streamStopped:raw.tracksEnded,errors:raw.workerErrors};
    const verdict=frameIdentityVerdict([row]);
    const unique=new Set(sent.map(c=>c.expected)).size;
    proof={...pairs,uniqueCheckedCodes:unique,pass:verdict.captureIdentityPass && unique>=2,failures:verdict.failures};
    if(!proof.pass) errors.push('marker-proof');
  }
  const releasePosts=sent.filter(x=>x.trigger==='release').length;
  return {posts:posts.length,totalReplies:results.length,terminating,stampErrors,missingOrWrongSource,
    peak,minGap,releasePosts,repeatsRejected:captures.filter(x=>x.kind==='duplicate-or-invalid').length,
    proof,errors,pass:!errors.length};
}
