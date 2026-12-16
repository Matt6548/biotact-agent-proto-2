// Runs in Chromium. Returns only aggregate metrics, release decisions and timings.
// JPEGs enter this browser through Playwright. No model points leave the page.
export async function replay({frames,clip,sampling,poseClock}) {
  const isMotion=clip==="motion";
  const indexTime=(i,clock)=>1000+(clock==="pts"?frames[i].t:frames[0].t+i*1000/29.97);
  const image = new Image();
  image.readyState=HTMLMediaElement.HAVE_CURRENT_DATA;
  let next, now=0, pending, post, delivered;
  image.requestVideoFrameCallback=cb=>{next=cb;};
  window.bySource=sampling==="source";
  const {PoseTracker}=sampling==="candidate"?window.v44:window.v43;
  const tracker=new PoseTracker({
    video:image,sourcePacing:sampling==="candidate",
    onResult(frame){ delivered=frame; },
    onStatus(status){ if(status.state==="error") throw Error("tracker error"); },
  });
  const worker=tracker.workerFactory();
  function exchange(message,transfer=[]) {
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error("CPU Pose timeout")),30000);
      worker.onmessage=({data})=>{
        clearTimeout(timeout);
        if(data.type==="result"||data.type==="ready")resolve(data);
        else reject(Error(data.type));
      };
      worker.onerror=()=>reject(Error("worker error"));
      worker.postMessage(message,transfer);
    });
  }
  const sequence=[], timeline=[];
  const clock=performance.now;
  try {
    const ready=await exchange({type:"init",delegate:"CPU"});
    if(ready.delegate!=="CPU")throw Error("CPU required");
    tracker.handleWorkerMessage(ready);
    tracker.worker={
      postMessage(msg,transfer){
        if(pending||msg.bitmap.width!==640||msg.bitmap.height!==(isMotion?480:360))
          throw Error("overlap or size mismatch");
        post=performance.now();
        pending=exchange(msg,transfer);
      },
      terminate(){worker.terminate();},
    };
    tracker.running=true;
    tracker.scheduleFrame();
    performance.now=()=>now;
    for(const [i,frame] of frames.entries()) {
      image.src="data:image/jpeg;base64,"+frame.data;
      await image.decode();
      image.videoWidth=image.naturalWidth;
      image.videoHeight=image.naturalHeight;
      now=indexTime(i,poseClock);
      const row=[i,frame.pts,frame.t,now,null,null];
      timeline.push(row);
      await next(now,{mediaTime:frame.t/1000});
      if(!pending)continue;
      const data=await pending;
      pending=null;
      now+=25; // #50 fixed callback budget, not a throughput measurement.
      delivered=null;
      tracker.handleWorkerMessage(data);
      if(!delivered)throw Error("missing tracker reply");
      row[4]=post;
      row[5]=now;
      sequence.push({i,frame:delivered});
    }
  } finally {
    performance.now=clock;
    tracker.stop();
    worker.terminate();
  }

  function score(version,detectorClock) {
    const engine=new window[version].FreePracticeEngine();
    engine.start();
    // Original #47/#50 annotations. Outside Boxer windows there is no ground truth.
    const labels=isMotion?[450,1400,2350,11300,12100,12900].map(t=>({t,up:0,down:0,okUp:0,okDown:0})):[];
    const bursts=isMotion?[]:[[2600,3350],[3400,4100],[7700,9300],[9800,10400],[13300,14070]]
      .map(([start,end])=>({start,end,arrivals:0,valid:0,run:0,longest:0,reset:0,primed:0,hits:0,left:0,right:0,starts:0,interruptions:0,ends:0,releases:[],reasons:{},direction:{}}));
    const summary={clip,sampling,poseClock,detectorClock,version,sent:sequence.length,detected:0,
      quality:0,validMs:0,rejected:0,strikes:0,events:[],labels,reasons:{},direction:{},releases:[],focus:[],posture:[]};
    const {geometry,phaseProbe,armComparison}=window.geometry59;
    const compareArms=armComparison();
    summary.headCounts={front:0,away:0,unknown:0,noArm:0};
    const angle=phaseProbe(false),directed=phaseProbe(true);
    if(version==="v44")summary.geometry={angle:[],directed:[],relative:[],oriented:[],turn:[]};
    let lastValid=null;
    const replies=[];
    function count(map,reason){map[reason]=(map[reason]||0)+1;}
    for(const {i,frame} of sequence) {
      const t=frames[i].t, timestampMs=indexTime(i,detectorClock);
      const reply=timestampMs+25;
      replies.push(reply);
      // Match the product's closed left boundary. Audit equality on unmodified clocks.
      while(reply-replies[0]>1000)replies.shift();
      if(detectorClock===poseClock && (frame.fps!==replies.length||frame.timestampMs!==timestampMs))
        throw Error("Unexpected tracker clock");
      const hands=["left","right"].map(side=>engine.analyzer.detectors[side]);
      const active=hands.map(d=>d.active);
      const {analysis,strike}=engine.onFrame({...frame,timestampMs,fps:replies.length});
      if(version==="v44"){
        const arms=geometry(frame,analysis);
        const alt=compareArms(reply,arms,frame);
        summary.headCounts[alt.cue]++;
        for(const k of ["relative","oriented","turn"])if(alt[k])summary.geometry[k].push([t,alt[k]]);
        for(const [name,probe] of [["angle",angle],["directed",directed]]){
          const hand=probe(reply,arms);
          if(hand)summary.geometry[name].push([t,hand]);
        }
      }
      const valid=analysis.quality.ok;
      const reason=analysis.directionReason;
      if(reason)count(summary.direction,reason);
      for(const key of analysis.quality.reasons)count(summary.reasons,key);
      summary.detected+=Number(!!frame.landmarks);
      summary.quality+=Number(valid);
      summary.rejected+=Number(!!frame.diagnostics.poseRejection);
      if(valid&&!analysis.trackingPrimed&&lastValid!==null)summary.validMs+=timestampMs-lastValid;
      lastValid=valid?timestampMs:null;
      if(strike){
        summary.strikes++;
        const {hand,durationMs,peakSpeed,straightness,displacement,extension,sampleCount,confidence}=strike;
        summary.events.push({sourceMs:t,timestampMs,frameIndex:i,hand,durationMs,peakSpeed,straightness,displacement,extension,sampleCount,confidence});
      }
      if(isMotion&&t>=5340&&t<=6340) {
        const status=analysis.quality.reasons.join("+") || reason || (analysis.trackingPrimed?"prime":"valid");
        const last=summary.posture.at(-1);
        if(last?.status===status){last.end=t;last.samples++;}
        else summary.posture.push({status,start:t,end:t,samples:1});
        if(version==="v43"){
          const probe=engine.analyzer.detectors.left.lastProbe;
          if(probe?.t===timestampMs){
            const {detected,peakSpeed,extension,straightness,displacement,durationMs,sampleCount}=probe;
            summary.releases.push({sourceMs:t,frameIndex:i,detected,peakSpeed,extension,straightness,displacement,durationMs,sampleCount});
          }
        } else if(analysis.directionMetrics||strike) {
          // Only scalar direction diagnostics for a base detector release.
          const metrics=Object.fromEntries(Object.entries(analysis.directionMetrics??{}).filter(
            ([k,v])=>Number.isFinite(v)&&["advance","transverse"].includes(k)));
          summary.focus.push({sourceMs:t,frameIndex:i,reason:reason??"confirmed",metrics});
        }
      }
      for(const b of bursts) {
        if(t<b.start||t>b.end)continue;
        b.arrivals++;
        b.run=!valid?0:analysis.trackingPrimed?1:b.run+1;
        b.longest=Math.max(b.longest,b.run);
        b.valid+=Number(valid);
        b.reset+=Number(!!analysis.trackingReset);
        b.primed+=Number(!!analysis.trackingPrimed);
        b.hits+=Number(!!strike);
        if(strike)b[strike.hand]++;
        hands.forEach((d,k)=>{
          if(version==="v43"&&d.lastProbe?.t===timestampMs) {
            const {detected,peakSpeed,extension,straightness,displacement,durationMs,sampleCount}=d.lastProbe;
            b.releases.push({sourceMs:t,frameIndex:i,hand:k===0?"left":"right",
              detected,peakSpeed,extension,straightness,displacement,durationMs,sampleCount});
          }
          if(!active[k]&&d.active)b.starts++;
          if(active[k]&&!d.active){
            if(analysis.trackingReset)b.interruptions++;
            else b.ends++;
          }
        });
        for(const key of analysis.quality.reasons)count(b.reasons,key);
        if(reason)count(b.direction,reason);
      }
      const p=frame.landmarks;
      if(!p||![11,12,15,16].every(k=>p[k]?.visibility>=.65))continue;
      for(const label of labels){
        const dt=t-label.t;
        if(Math.abs(dt)<=175&&p[15].y<p[11].y&&p[16].y<p[12].y){
          label.up++; if(valid)label.okUp++;
        }
        if(dt>=225&&dt<=580&&p[15].y>p[11].y&&p[16].y>p[12].y){
          label.down++; if(valid)label.okDown++;
        }
      }
    }
    if(!isMotion)return {...summary,bursts,matched:bursts.filter(b=>b.hits>0).length};
    return {...summary,rawCycles:labels.filter(l=>l.up&&l.down).length,validCycles:labels.filter(l=>l.okUp&&l.okDown).length};
  }
  // Fixed-result cross-over changes only analyzer time. Different frame subsets
  // would confound the comparison. Do not cross the two clocks for Boxer.
  const clocks=isMotion&&sampling==="source"?["pts","uniform"]:[poseClock];
  return {timeline,rows:clocks.flatMap(c=>["v43","v44"].map(v=>score(v,c)))};
}
