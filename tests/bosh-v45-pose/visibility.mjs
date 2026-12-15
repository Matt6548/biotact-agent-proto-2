// Disjoint masks + marginal counts. A frame may fail several gates at once.
export function visibilityStats(rows) {
  const masks=Array(16).fill(0), below=[0,0,0,0], reasons={}, stance={};
  let unknown=0, late=0, gaps=0, prior=null, usable=0, longest=0, run=0;
  const bump=(target,key)=>{target[key]=(target[key]??0)+1;};
  for(const x of rows) {
    const mask=x.mask;
    if(mask===null) unknown++;
    else {
      if(!Number.isInteger(mask)||mask<0||mask>15)throw Error("bad visibility mask");
      masks[mask]++;
      for(let j=0;j<4;j++)if(mask & 1<<j)below[j]++;
    }
    const gap=prior!==null && (x.stamp<=prior || x.stamp-prior>180);
    if(gap)gaps++;
    prior=x.stamp;
    if(x.age>180)late++;
    for(const key of x.gates)bump(reasons,key);
    if(x.posture)bump(stance,x.posture);
    if(x.ready && x.detected && x.age>=0 && x.age<=180 && !x.posture) {
      usable++;
      run=gap || x.primed ? 1 : run+1;
      longest=Math.max(longest,run);
    } else run=0;
  }
  return {n:rows.length,unknown,below,masks,reasons,stance,late,gaps,usable,longest};
}
