// Wall clock, real CPU worker, synthetic 25 Hz delivery of decoded human footage.
// This is an input stress test, not a physical camera or rVFC identity test.
export async function paced({frames}) {
  const {PoseTracker,FreePracticeEngine,armMask,torsoFrame}=window.probe45;
  const engine=new FreePracticeEngine(), rows=[],blocks=[];
  for(let i=0;i<frames;i+=10)
    blocks.push(new Uint8Array(await (await fetch("/block/"+i)).arrayBuffer()));
  const video=document.createElement("canvas");
  video.width=video.videoWidth=640;
  video.height=video.videoHeight=480;
  video.readyState=2;
  const g=video.getContext("2d",{willReadFrequently:true});
  let next,active=-1,start,error,callbackSkips=0,deadlineMiss=0;
  video.requestVideoFrameCallback=cb=>{next=cb;};
  const tracker=new PoseTracker({video,sourcePacing:true,
    onStatus:s=>{if(s.state==="error")error=s.message;},
    onResult:f=>{
      const {analysis:a,strike}=engine.onFrame(f);
      rows.push({i:active,stamp:f.timestampMs-start,reply:f.receivedAtMs-start,age:f.diagnostics.frameToResultMs,
        inference:f.inferenceMs,ready:a.quality.ok,primed:!!a.trackingPrimed,gates:a.quality.reasons,
        detected:!!f.landmarks,mask:armMask(f.landmarks),side:strike?strike.hand==="left"?"L":"R":null,
        posture:f.landmarks&&f.worldLandmarks?torsoFrame(f.worldLandmarks,f.landmarks).stance??null:null});
    }});
  const worker=tracker.worker=tracker.workerFactory();
  const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
  try {
    await new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error("init timeout")),30000);
      worker.onmessage=({data})=>{
        if(data.type!=="ready" || data.delegate!=="CPU")return fail(Error("CPU required"));
        clearTimeout(timer);
        tracker.handleWorkerMessage(data);
        ok();
      };
      worker.onerror=()=>fail(Error("worker init"));
      worker.postMessage({type:"init",delegate:"CPU"});
    });
    worker.onmessage=({data})=>tracker.handleWorkerMessage(data);
    worker.onerror=()=>{error="worker";};
    engine.start();
    tracker.running=true;
    tracker.scheduleFrame();
    const size=640*480*3/2;
    start=performance.now();
    for(let i=0;i<frames;i++) {
      const due=start+40*i;
      while(performance.now()<due)await sleep(due-performance.now());
      if(performance.now()>=due+40){deadlineMiss++;continue;}
      const frame=new VideoFrame(blocks[Math.floor(i/10)].subarray(i%10*size,(i%10+1)*size),
        {format:"I420",codedWidth:640,codedHeight:480,timestamp:i*40000});
      g.drawImage(frame,0,0);
      frame.close();
      engine.tick(.04);
      const before=tracker.lastSentAt, busy=tracker.frameBusy;
      await next(performance.now(),{mediaTime:i*.04});
      if(busy || tracker.lastSentAt===before)callbackSkips++;
      else active=i;
      if(error)throw Error(error);
    }
    const period=frames*40;
    while(performance.now()-start<period || tracker.frameBusy) {
      if(performance.now()-start>period+3000)throw Error("missing final reply");
      await sleep(5);
    }
    if(error)throw Error(error);
    return {rows,period,callbackSkips,deadlineMiss};
  } finally {tracker.stop();}
}
