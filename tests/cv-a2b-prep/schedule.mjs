// Exact A1 draw descriptor sequence. No images or inference.
import {createHash} from 'node:crypto';
export const expectedHash='cfbe61cfda646fcc6dc21fca7dc0b3f475cdebf0fb9e016c29f701d77290a303';
export function schedule(){
 const rows=[];let source='thumbs-up',stamp=0;
 const pulse=u=>u<=0||u>=1?1:Math.exp(Math.log(1.48)*(u<.42?u/.42:(1-u)/.58));
 const single=primary=>({primary,second:0}),dual=(primary,second=.70,occlusion=0)=>({primary,x:160,fit:300,second,occlusion}),blank=()=>single(0);
 const segment=(label,duration,fn)=>{for(let t=0;t<duration;t+=100){const s=fn(t);rows.push({label,stamp,primary:s.primary,second:s.second??0,occlusion:s.occlusion??0,x:s.x??320,fit:s.fit??640,source,expectedHands:s.expected??(Number(s.primary>0)+Number(s.second>0))});stamp+=100;}};
 segment('warm',1800,()=>single(.72));
 for(const scale of [.72,.40,.25]){
  segment('blank-before-'+scale,700,blank);
  segment('single-warm-'+scale,1300,()=>single(scale));
  for(const duration of [820,1000,1250])segment('single-'+scale+'-'+duration,duration+900,t=>single(scale*pulse((t-200)/duration)));
 }
 segment('blank-before-dual',900,blank);segment('dual-visible',1500,()=>dual(.86));segment('dual-visible-motion',2200,t=>dual(.86*pulse((t-200)/1000)));
 segment('dual-known',1200,()=>dual(.86));segment('dual-occluded-motion',2000,t=>dual(.86*pulse((t-50)/1000),.70,.87));segment('dual-reappears',1200,()=>dual(.86));
 segment('dual-exit-motion',1800,t=>dual(.86*pulse((t-50)/1000),0));segment('single-settle',1400,()=>dual(.86,0));segment('single-after-exit',2100,t=>dual(.86*pulse((t-200)/1000),0));
 segment('blank-before-hidden',900,blank);segment('hidden-warm',1400,()=>dual(.86,.25,.65));segment('hidden-never-seen-motion',2200,t=>dual(.86*pulse((t-200)/1000),.25,.65));
 segment('blank-before-loss',900,blank);segment('loss-warm',1400,()=>single(.72));segment('interrupted-motion',1800,t=>t>=350&&t<850?blank():single(.72*pulse((t-100)/1200)));
 segment('loss-settle',1300,()=>single(.72));segment('single-after-loss',2100,t=>single(.72*pulse((t-200)/1000)));segment('last-blank',700,blank);
 source='genuine-two';
 for(const scale of [1,.72,.55,.45]){segment('genuine-blank-'+scale,700,blank);segment('genuine-cold-'+scale,1200,()=>({...single(scale),expected:2}));}
 segment('genuine-blank-warm',700,blank);
 for(const scale of [1,.72,.55,.45])segment('genuine-warm-'+scale,1200,()=>({...single(scale),expected:2}));
 return rows;
}
export function descriptorHash(rows){return createHash('sha256').update(JSON.stringify(rows.map(r=>[r.label,r.stamp,r.primary,r.second,r.occlusion,r.x,r.fit,r.source,r.expectedHands]))).digest('hex');}
