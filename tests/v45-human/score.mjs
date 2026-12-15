import {visibilityStats} from "../bosh-v45-pose/visibility.mjs";

export function score(rows, windows, mode) {
  let next=0;
  const result=windows.map(([start,end,label])=>{
    if(start!==next || end<start || end>=rows.length)throw Error("window coverage");
    next=end+1;
    const part=rows.slice(start,next),stats=visibilityStats(part);
    const side=mode==="mirror"?({L:"R",R:"L"}[label]??label):label;
    const target=side==="L"||side==="R";
    const events=part.filter(x=>x.side).map(x=>[x.i,x.side]);
    const raw=events.find(([,hand])=>hand===side);
    const accepted=part.filter(x=>x.ready && x.detected && x.age>=0 && x.age<=180);
    const maxGap=timely=>Math.max(0,...timely.map((x,i)=>x.stamp-(timely[i-1]?.stamp??start*40)),
      (end+1)*40-(timely.at(-1)?.stamp??start*40));
    const observable=arr=>arr.length*5>=part.length*4 && maxGap(arr)<=180;
    const usable=accepted.filter(x=>!x.posture);
    const complete=observable(accepted), aligned=observable(usable);
    // Preserve the raw event for review. Only an eligible sample inside an
    // observable, aligned window can contribute a confirmed match.
    const correct=target && complete && aligned ? usable.find(x=>x.side===side) : null;
    const releases=part.flatMap(x=>x.releases[side]?[x.releases[side]]:[]);
    const firstLoss=part.find(x=>x.gates.length)?.gates[0]??null;
    const verdict=correct?"matched":!complete?"insufficient":!aligned?"stance":
      target?"miss":events.length?"false-positive":"quiet";
    return {start,end,side,events,extra:events.length-Number(!!correct),verdict,firstLoss,
      matchingEventMs:raw?(raw[0]-start)*40+25:null,
      confirmMs:correct?(correct.i-start)*40+25:null,admitted:accepted.length,usable:stats.usable,
      reasons:stats.reasons,stance:stats.stance,below:stats.below,longest:stats.longest,releases};
  });
  if(next!==rows.length)throw Error("unlabelled tail");
  return result;
}
