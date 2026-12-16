// Browser only. Keep landmarks inside this page. Clock follows source PTS,
// not host load. Real inference time is recorded separately by the worker.
export async function probe({frames,mode,labels}) {
  const {shadow,PoseTracker, FreePracticeEngine, armMask, torsoFrame}=window.probe45;
  const {geometry,phaseProbe,summarize}=window.probe45;
  const angle=phaseProbe(false), directed=phaseProbe(true), trace=[];
  const compareArms=window.probe45.armComparison();
  const canvas=document.createElement("canvas");
  const g=canvas.getContext("2d",{willReadFrequently:true});
  canvas.width=canvas.videoWidth=640;
  canvas.height=canvas.videoHeight=480;
  canvas.readyState=2;
  if(mode==="mirror")g.setTransform(-1,0,0,1,640,0);
  let next,now=0,pending,delivered;
  canvas.requestVideoFrameCallback=f=>{next=f;};
  const tracker=new PoseTracker({video:canvas,sourcePacing:true,
    onResult:f=>{delivered=f;},onStatus:s=>{if(s.state==="error")throw Error(s.message);}});
  const worker=tracker.workerFactory();
  function exchange(msg, transfer=[]) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("Pose timeout")),30000);
      worker.onmessage=({data})=>{
        clearTimeout(timer);
        if(data.type==="ready"||data.type==="result")resolve(data);
        else reject(Error(data.error||data.type));
      };
      worker.onerror=()=>reject(Error("worker failed"));
      worker.postMessage(msg,transfer);
    });
  }
  const clock=performance.now, rows=[],engine=new FreePracticeEngine();
  try {
    const ready=await exchange({type:"init",delegate:"CPU"});
    if(ready.delegate!=="CPU")throw Error("CPU required");
    tracker.handleWorkerMessage(ready);
    tracker.worker={postMessage(msg,transfer){
      if(pending || msg.bitmap.width!==640 || msg.bitmap.height!==480)throw Error("capture");
      pending=exchange(msg,transfer);
    },terminate(){worker.terminate();}};
    tracker.running=true;
    tracker.scheduleFrame();
    performance.now=()=>now;
    engine.start();
    const center=shadow(FreePracticeEngine,false), smooth=shadow(FreePracticeEngine,true);
    const size=640*480*3/2;
    let chunk;
    for(let i=0;i<frames;i++) {
      if(i%10===0)chunk=new Uint8Array(await (await fetch("/block/"+i)).arrayBuffer());
      const source=new VideoFrame(chunk.subarray(i%10*size,(i%10+1)*size),{
        format:"I420",codedWidth:640,codedHeight:480,timestamp:i*40000});
      if(mode==="crop")g.drawImage(source,48,60,384,288,0,0,640,480);
      else g.drawImage(source,0,0);
      source.close();
      now=1000+i*40;
      await next(now,{mediaTime:i*.04});
      if(!pending)throw Error("unsampled frame "+i);
      const data=await pending;
      pending=delivered=null;
      now+=25;
      tracker.handleWorkerMessage(data);
      if(delivered?.timestampMs!==now-25)throw Error("delivery");
      engine.tick(.04);
      const {analysis:a,strike}=engine.onFrame(delivered);
      const {landmarks,worldLandmarks}=delivered;
      const posture=worldLandmarks&&landmarks?torsoFrame(worldLandmarks,landmarks).stance:null;
      function measurements(subject,hit) {
        const releases={};
        for(const [hand,d] of Object.entries(subject.analyzer.detectors)) {
          const e=d.lastProbe, c=d.config;
          if(e?.t!==delivered.timestampMs)continue;
          releases[hand==="left"?"L":"R"]=e.detected ? "accepted" :
            e.peakSpeed<c.minPeakSpeed ? "peak" : e.durationMs<c.minDurationMs ? "duration" :
            e.displacement<c.minDisplacement ? "displacement" : e.straightness<c.minStraightness ? "straightness" :
            e.extension<c.minExtension ? "extension" : d.directionMetrics?.reason??"not-forward";
        }
        return {releases,side:hit?hit.hand==="left"?"L":"R":null};
      }
      function compare(subject){
        subject.tick(.04);
        const result=subject.onFrame(delivered);
        if(result.analysis.quality.ok!==a.quality.ok)throw Error("shadow admission mismatch");
        return measurements(subject,result.strike);
      }
      const arms=geometry(delivered,a);
      trace.push(arms);
      const alt=compareArms(now,arms,delivered);
      rows.push({cue:alt.cue,turn:{side:alt.turn,releases:{}},relative:{side:alt.relative,releases:{}},
        oriented:{side:alt.oriented,releases:{}},angle:{side:angle(now,arms),releases:{}},
        directed:{side:directed(now,arms),releases:{}},i,stamp:i*40,age:delivered.diagnostics.frameToResultMs,
        ready:a.quality.ok,primed:!!a.trackingPrimed,gates:a.quality.reasons,
        mask:armMask(landmarks),detected:!!landmarks,posture:posture??null,
        ...measurements(engine,strike),center:compare(center),smooth:compare(smooth),inference:data.inferenceMs});
    }
    return {rows,audit:window.probe45.audit(trace,rows,labels,mode),angles:summarize(trace,labels,mode)};
  } finally {
    performance.now=clock;
    tracker.stop();
    worker.terminate();
  }
}
