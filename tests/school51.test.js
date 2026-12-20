import test from "node:test";
import assert from "node:assert/strict";
import {Vector3,Box3} from "three";
import {createFighter} from "../src/air/cast3d.js";

test("three solid costumes, grounded support foot, two distinct palm sweeps and deterministic seek",()=>{
  for(const role of ["master","jade","rust"]){
    const {root,pose,palm,feet}=createFighter(role);
    const bounds=new Box3().setFromObject(root,true).getSize(new Vector3());
    assert.ok(bounds.y>1.6 && bounds.z>.32);
    assert.ok(root.getObjectByName(role+" headdress").isMesh);
    const anchor=feet[0].getWorldPosition(new Vector3());
    const tip=new Vector3(),point=new Vector3();
    const peaks=[0,0];
    for(let i=0;i<=900;i++){
      const t=i/60;
      pose(t);
      const ankle=feet[0].getWorldPosition(point);
      assert.ok(ankle.distanceTo(anchor)<1e-8);
      assert.ok(feet[1].getWorldPosition(point).y>=anchor.y-1e-8);
      const x=palm.getWorldPosition(point).x;
      assert.ok(Number.isFinite(x));
      if(t>4 && t<7)peaks[0]=Math.max(peaks[0],x);
      if(t>9 && t<11)peaks[1]=Math.max(peaks[1],x);
      if(i===570)tip.copy(point);
    }
    assert.ok(peaks.every(x=>x>.57),role);
    pose(9.5);
    assert.ok(palm.getWorldPosition(point).distanceTo(tip)<1e-8);
  }
});
