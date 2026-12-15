// Lab only. Use exactly the same gates, speed, detector thresholds and set
// of admissible samples as the product. Shift geometry to the centre sample
// of the trailing three speed estimates, with or without 1:2:1 smoothing.
// The confirmation timestamp stays at the current sample; never backdate.
export function shadow(Engine,smooth) {
  const engine=new Engine();
  for(const detector of Object.values(engine.analyzer.detectors)) {
    let history=[];
    const reset=detector.reset.bind(detector);
    const update=detector.update.bind(detector);
    detector.reset=()=>{history=[]; reset();};
    detector.update=sample=>{
      history.push(sample);
      if(history.length<3)return null;
      const [a,b,c]=history;
      history.shift();
      function geometry(key,fields) {
        const out={...b[key]};
        if(smooth)for(const f of fields)out[f]=(a[key][f]+2*b[key][f]+c[key][f])/4;
        return out;
      }
      const bodyPoint=geometry("bodyPoint",["forward","side","vertical"]);
      bodyPoint.stance ||= a.bodyPoint.stance || c.bodyPoint.stance;
      return update({...sample,point:geometry("point",["x","y","z"]),
        origin:geometry("origin",["x","y","z"]),bodyPoint});
    };
  }
  engine.start();
  return engine;
}
