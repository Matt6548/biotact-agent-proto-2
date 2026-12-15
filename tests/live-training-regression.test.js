import test from "node:test";
import assert from "node:assert/strict";
import { LiveTrainingAnalyzer } from "../src/features/live-training.js";

const ESSENTIAL=[11,12,13,14,15,16,23,24];

function poseFrame({t,wristX,fps=30}){
  const landmarks=Array(33).fill(null);
  const worldLandmarks=Array(33).fill(null);

  for(const index of ESSENTIAL){
    landmarks[index]={x:.5,y:.5,z:0,visibility:.96};
  }

  worldLandmarks[11]={x:-.25,y:.2,z:0};
  worldLandmarks[12]={x:.25,y:.2,z:0};
  worldLandmarks[23]={x:-.16,y:.68,z:0};
  worldLandmarks[24]={x:.16,y:.68,z:0};
  worldLandmarks[15]={x:-.25,y:.2,z:-.15-wristX,visibility:.96};
  worldLandmarks[16]={x:0,y:.2,z:0,visibility:.96};

  return{landmarks,worldLandmarks,timestampMs:t,fps};
}

function runTrace(xs){
  const analyzer=new LiveTrainingAnalyzer();
  const strikes=[];
  xs.forEach((x,index)=>{
    const result=analyzer.analyze(poseFrame({t:index*33,wristX:x}));
    if(result.strike)strikes.push(result.strike);
  });
  return strikes;
}

test("synthetic straight-punch trace produces exactly one strike",()=>{
  const xs=[
    0,0,0,
    .08,.16,.24,.32,.40,
    .40,.40,.40,.40,
  ];
  const strikes=runTrace(xs);
  assert.equal(strikes.length,1);
  assert.equal(strikes[0].hand,"left");
  assert.ok(strikes[0].peakSpeed>=2.2);
  assert.ok(strikes[0].straightness>.95);
});

test("slow controlled hand movement does not trigger a strike",()=>{
  const xs=[0,.01,.02,.03,.04,.05,.06,.07,.08,.09,.10,.11,.12,.13,.14];
  const strikes=runTrace(xs);
  assert.equal(strikes.length,0);
});

test("single-frame landmark spike is suppressed by median speed filtering",()=>{
  const xs=[0,0,0,.35,.35,.35,.35,.35];
  const strikes=runTrace(xs);
  assert.equal(strikes.length,0);
});

test("poor framing blocks strike emission even when wrist motion is fast",()=>{
  const analyzer=new LiveTrainingAnalyzer();
  const strikes=[];
  const xs=[0,0,0,.08,.16,.24,.32,.40,.40,.40,.40];
  xs.forEach((x,index)=>{
    const f=poseFrame({t:index*33,wristX:x});
    f.landmarks[11]={x:1.02,y:.5,z:0,visibility:.96};
    f.landmarks[23]={x:1.02,y:.5,z:0,visibility:.96};
    f.landmarks[24]={x:1.02,y:.5,z:0,visibility:.96};
    const result=analyzer.analyze(f);
    if(result.strike)strikes.push(result.strike);
  });
  assert.equal(strikes.length,0);
});


test("tracking loss breaks an in-progress strike trajectory",()=>{
  const analyzer=new LiveTrainingAnalyzer();
  const strikes=[];

  const before=[0,0,.08,.16,.24];
  before.forEach((x,index)=>{
    const result=analyzer.analyze(poseFrame({t:index*33,wristX:x}));
    if(result.strike)strikes.push(result.strike);
  });

  const lost=poseFrame({t:165,wristX:.24});
  lost.landmarks[11].visibility=.1;
  lost.landmarks[12].visibility=.1;
  lost.landmarks[23].visibility=.1;
  const lostResult=analyzer.analyze(lost);
  assert.equal(lostResult.trackingReset,true);

  const after=[.40,.40,.40,.40];
  after.forEach((x,index)=>{
    const result=analyzer.analyze(poseFrame({t:198+index*33,wristX:x}));
    if(result.strike)strikes.push(result.strike);
  });

  assert.equal(strikes.length,0);
});

test("first good frame after tracking loss primes velocity at zero",()=>{
  const analyzer=new LiveTrainingAnalyzer();
  analyzer.analyze(poseFrame({t:0,wristX:0}));

  const lost=poseFrame({t:33,wristX:0});
  lost.landmarks[23].x=1.2;
  lost.landmarks[24].x=1.2;
  lost.landmarks[11].x=1.2;
  analyzer.analyze(lost);

  const recovered=analyzer.analyze(poseFrame({t:66,wristX:.5}));
  assert.equal(recovered.quality.ok,true);
  assert.equal(recovered.trackingPrimed,true);
  assert.equal(recovered.metrics.leftWristSpeed,0);
  assert.equal(recovered.strike,null);
});

test("missing wrist world landmark invalidates tracking safely",()=>{
  const analyzer=new LiveTrainingAnalyzer();
  const f=poseFrame({t:0,wristX:0});
  f.worldLandmarks[15]=null;
  const result=analyzer.analyze(f);
  assert.equal(result.quality.ok,false);
  assert.ok(result.quality.reasons.includes("missing-wrist-world"));
  assert.equal(result.strike,null);
});

test("bad numeric inputs reset motion and never authorise a valid-looking path",()=>{
  for(const bad of [NaN,Infinity,-Infinity,"30"]){
    for(const key of ["visibility","fps"]){
      const a=new LiveTrainingAnalyzer();
      for(const [i,x] of [0,0,0,.08,.16,.24,.32,.4,.4,.4,.4,.4].entries()){
        const frame=poseFrame({t:i*33,wristX:x});
        if(key==="fps")frame.fps=bad;
        else frame.landmarks[16].visibility=bad;
        const v=a.analyze(frame);
        assert.equal(v.quality.ok,false);
        assert.equal(v.trackingReset,true);
        assert.equal(v.strike,null);
      }
      assert.equal(a.analyze(poseFrame({t:500,wristX:0})).trackingPrimed,true);
    }
  }
});

test("a future worker timestamp cannot be clamped to a fresh frame",async()=>{
  const {PoseTracker}=await import("../src/vision/pose-tracker.js");
  const analyzer=new LiveTrainingAnalyzer();
  let result;
  const tracker=new PoseTracker({onResult:frame=>{result=analyzer.analyze(frame);}});
  for(let i=0;i<28;i++)
    tracker.handleWorkerMessage({type:"result",...poseFrame({t:performance.now()+500+i,wristX:0})});
  assert.deepEqual(result.quality.reasons,["stale-frame"]);
  assert.equal(result.trackingReset,true);
});
