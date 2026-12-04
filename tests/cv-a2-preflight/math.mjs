// QA-only pure arithmetic; no model, SDK, network or browser imports.
// Source convention: OpenCV Zoo MP-PalmDet at 48b10fa505aeb51fbd127fc60a5c660040e823b7.
// Candidate decoder, not verified against actual ONNX tensors yet.
export const SIDE=192;
export function anchors(){
 const a=[];
 for(const [grid,repeats] of [[24,2],[12,6]])for(let y=0;y<grid;y++)for(let x=0;x<grid;x++)for(let k=0;k<repeats;k++)a.push([(x+.5)/grid,(y+.5)/grid]);
 return a;
}
export function letterbox(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw Error('invalid dimensions');
 const ratio=SIDE/Math.max(width,height);
 const w=Math.max(1,Math.floor(width*ratio+1e-9)),h=Math.max(1,Math.floor(height*ratio+1e-9));
 return {width,height,w,h,left:Math.floor((SIDE-w)/2),top:Math.floor((SIDE-h)/2),sx:w/width,sy:h/height};
}
export function inverseBox(box,meta){
 return [(box[0]-meta.left)/meta.sx,(box[1]-meta.top)/meta.sy,(box[2]-meta.left)/meta.sx,(box[3]-meta.top)/meta.sy];
}
export function validBox(b){return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>b[0]&&b[3]>b[1];}
export function iou(a,b){
 if(!validBox(a)||!validBox(b))return 0;
 const overlap=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
 return overlap/((a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-overlap);
}
export function nms(candidates,threshold=.3){
 if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw Error('invalid NMS threshold');
 if(!Array.isArray(candidates)||candidates.some(c=>!validBox(c.box)||!Number.isFinite(c.score)||c.score<0||c.score>1))throw Error('invalid candidate');
 const ordered=candidates.map((c,i)=>({...c,index:i})).sort((a,b)=>b.score-a.score||a.index-b.index);
 const kept=[];
 for(const c of ordered)if(!kept.some(k=>iou(k.box,c.box)>threshold))kept.push(c);
 return kept;
}
export function decode(regressions,logits,meta,{scoreThreshold=.5,nmsThreshold=.3}={}){
 const a=anchors();
 if(regressions.length!==a.length*18||logits.length!==a.length||!Number.isFinite(scoreThreshold)||scoreThreshold<0||scoreThreshold>1)throw Error('unexpected model tensor contract');
 const candidates=[];
 for(let i=0;i<a.length;i++){
  const logit=logits[i],offset=i*18;
  if(!Number.isFinite(logit))throw Error('invalid score');
  for(let j=0;j<18;j++)if(!Number.isFinite(regressions[offset+j]))throw Error('invalid regression');
  const score=1/(1+Math.exp(-logit));
  if(score<scoreThreshold)continue;
  const [dx,dy,w,h]=regressions.subarray(offset,offset+4);
  const cx=a[i][0]*SIDE+dx,cy=a[i][1]*SIDE+dy;
  const box=inverseBox([cx-w/2,cy-h/2,cx+w/2,cy+h/2],meta);
  if(!validBox(box))throw Error('invalid high-confidence box');
  candidates.push({box,score,anchor:i});
 }
 return nms(candidates,nmsThreshold);
}
// Never a product permission signal. Only a research veto simulation.
// Require exact frame/session match, fresh completion, and independently
// associated single candidate. Empty, stale, ambiguous or malformed is neutral.
export function shadowEvidence({primary,probe,now,maxAgeMs=100}){
 if(!Number.isFinite(now)||!Number.isFinite(maxAgeMs)||maxAgeMs<0||!primary||!probe||
 !Number.isSafeInteger(primary.session)||!Number.isSafeInteger(primary.frame)||!Number.isFinite(primary.captureMs)||
 probe.session!==primary.session||probe.frame!==primary.frame||probe.captureMs!==primary.captureMs||
 !Number.isFinite(probe.completeMs)||probe.completeMs<primary.captureMs||now<probe.completeMs||now-primary.captureMs>maxAgeMs||
 probe.status!=='ok'||!Array.isArray(primary.boxes)||!Array.isArray(probe.boxes)||
 [...primary.boxes,...probe.boxes].some(b=>!validBox(b)))return 'uncertain';
 if(primary.boxes.length>1||probe.boxes.length>1)return 'multiple-or-uncertain';
 if(primary.boxes.length!==1||probe.boxes.length!==1)return 'uncertain';
 return iou(primary.boxes[0],probe.boxes[0])>=.5?'one-consistent':'uncertain';
}
export function shadowOutput(primaryEvent,primaryPreview,evidence){
 return {event:evidence==='one-consistent'&&primaryEvent===true,preview:evidence==='one-consistent'&&primaryPreview===true};
}
