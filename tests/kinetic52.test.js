import test from "node:test";
import assert from "node:assert/strict";
import {Quaternion,Vector3} from "three";
import {createFighter} from "../src/air/cast3d.js";
import {formAt,strokes} from "../src/air/technique.js";
import {lesson} from "../src/air/lesson.js";
import {framing} from "../src/air/courtyard.js";

test("all three leading arms reach the measured path with fixed bones and no elbow flip",()=>{
  for(const role of ["master","jade","rust"]){
    const {root,pose}=createFighter(role);
    const joints=["near arm","near arm bend","near arm end"].map(k=>root.getObjectByName(k));
    let prev;
    for(let i=0;i<=1800;i++){
      const t=i/120;
      pose(t);
      const [a,b,c]=joints.map(j=>j.getWorldPosition(new Vector3()));
      assert.ok(Math.abs(a.distanceTo(b)-.339)<1e-8);
      assert.ok(Math.abs(b.distanceTo(c)-.315)<1e-8);
      assert.ok(a.distanceTo(c)<.643);
      assert.ok(c.distanceTo(formAt(t,role).wrist)<1e-8);
      const q=joints.map(j=>j.getWorldQuaternion(new Quaternion()));
      if(prev)q.forEach((v,k)=>assert.ok(v.angleTo(prev[k])<.1,role+" "+k+" at "+t));
      prev=q;
    }
  }
});

test("master leads with the body, accelerates through the glove, and folds back into guard",()=>{
  const {root,pose}=createFighter();
  const nodes=["Pelvis","near arm","near arm bend","near arm end"].map(k=>root.getObjectByName(k));
  const glove=root.getObjectByName("near glove");
  pose(strokes[0].end-.01);
  assert.ok(glove.morphTargetInfluences[0]>0);
  pose(strokes[0].end);
  assert.deepEqual(glove.morphTargetInfluences,[0,0]);
  const peaks=nodes.map(()=>({speed:0,t:0}));
  let prev;
  for(let i=2148;i<=2340;i++){
    const t=i/240;
    pose(t);
    const now=nodes.map(n=>n.getWorldPosition(new Vector3()));
    if(prev)now.forEach((n,k)=>{
      const speed=n.distanceTo(prev[k])*240;
      if(speed>peaks[k].speed)peaks[k]={speed,t};
    });
    prev=now;
  }
  assert.deepEqual(glove.morphTargetInfluences,[0,1]);
  for(let k=1;k<peaks.length;k++)assert.ok(peaks[k].t>peaks[k-1].t);
  assert.ok(peaks[3].speed>4 && peaks[3].speed<6);
  const {frames}=lesson();
  const lag=frames.findIndex(([s])=>s.extinguished)*10-peaks[3].t*1000;
  assert.ok(lag>=40 && lag<=150);
  pose(9.5);
  const elbow=nodes[2].getWorldPosition(new Vector3());
  const wrist=nodes[3].getWorldPosition(new Vector3());
  const hand=new Vector3(0,1,0).applyQuaternion(nodes[3].getWorldQuaternion(new Quaternion()));
  assert.ok(hand.dot(wrist.clone().sub(elbow).normalize())>.9999);
  pose(10.29);
  assert.ok(wrist.x-nodes[3].getWorldPosition(new Vector3()).x>.45);
});

test("a static or shortened path cannot put out the flame on a timer",()=>{
  for(const gain of [0,.5,1]){
    const {impulses,frames}=lesson(t=>{
      const {wrist}=formAt(t);
      return {wrist:{x:gain*wrist.x,y:1.25+gain*(wrist.y-1.25)}};
    });
    assert.equal(frames.length,1501);
    if(!gain)assert.equal(impulses.length,0);
    assert.equal(impulses.filter(g=>g.out).length,Number(gain===1));
    assert.ok(frames.slice(0,940).every(([s])=>!s.extinguished));
    if(gain===1){
      assert.ok(frames.slice(440,560).some(([s])=>s.tilt>.4));
      assert.ok(frames[1000][0].extinguished);
      assert.ok(!frames[1290][0].extinguished && frames[1290][0].ignition===1);
    }else assert.ok(frames.every(([s])=>!s.extinguished));
  }
});

test("the camera holds both strokes throughout the forward motion and suppresses cuts on reduced motion",()=>{
  for(const p of [0,.5,1])for(const a of [-13,0,13]){
    for(const [t,shot] of [[0,"wide"],[4.48,"palm"],[5.24,"palm"],[7.4,"guard"],
        [8.95,"fist"],[9.5,"fist"],[10.34,"fist"],[11.33,"ember"],[12.48,"wide"]]){
      assert.equal(framing(t,p,a).shot,shot);
      assert.deepEqual(framing(t,p,a,true),framing(0,p,a,true));
    }
  }
});
