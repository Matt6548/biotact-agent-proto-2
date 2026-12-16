// The fixed replay feeds one sample per source frame. Reject broken timelines
// before comparing algorithms, even if their total row counts agree.
export function checkTimeline(rows,frames){
  if(rows.length!==frames)throw Error("frame count");
  for(const [i,row] of rows.entries()){
    if(row.i!==i || row.stamp!==i*40 || !Number.isFinite(row.age))
      throw Error("invalid observation at "+i);
  }
}

export function totals(windows){
  const side=key=>({expected:windows.filter(w=>w.side===key).length,
    matched:windows.filter(w=>w.side===key&&w.verdict==="matched").length});
  const target=w=>w.side==="L"||w.side==="R";
  const unresolved=w=>w.verdict==="insufficient"||w.verdict==="stance";
  const positive=windows.filter(target), negative=windows.filter(w=>!target(w));
  return {L:side("L"),R:side("R"),
    misses:positive.filter(w=>w.verdict==="miss").length,
    unresolvedPositive:positive.filter(unresolved).length,
    wrongHandEvents:positive.reduce((n,w)=>n+w.events.filter(([,h])=>h!==w.side).length,0),
    negatives:negative.length,quiet:negative.filter(w=>w.verdict==="quiet").length,
    unresolvedNegative:negative.filter(unresolved).length,
    rawNegativeEvents:negative.reduce((n,w)=>n+w.events.length,0),
    extras:windows.reduce((n,w)=>n+w.extra,0)};
}
