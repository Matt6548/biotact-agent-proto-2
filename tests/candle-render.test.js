import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createWaxGeometry } from "../src/render/candle-geometry.js";
import { CandleRenderer, createCandleCamera, approachVisual, flameShellCount, trayDetail, smokePosition, smokeAge, smokeOpacityAt } from "../src/render/candle-renderer.js";
import { TrackingRenderBudget } from "../src/render/tracking-render-budget.js";
import {
  flameVertexShader, flameFragmentShader, glowFragmentShader,
  smokeVertexShader, smokeFragmentShader,
} from "../src/render/candle-shaders.js";

test("single wax mesh has finite geometry, a real inset well, and mobile-friendly density", () => {
  const geometry = createWaxGeometry();
  const positions = geometry.getAttribute("position");
  assert.ok(positions.count < 1800);
  assert.ok(geometry.index.count / 3 < 3500);
  assert.ok([...positions.array].every(Number.isFinite));
  assert.ok(geometry.getAttribute("normal"));
  assert.ok(geometry.getAttribute("color"));
  const top = [];
  const inner = [];
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius > 0.54 && y > 1.04) top.push(y);
    if (radius < 0.30 && y > 0.97) inner.push(y);
  }
  assert.ok(top.length > 20 && inner.length > 20);
  assert.ok(Math.max(...top) - Math.min(...inner) > 0.045);
  assert.ok(geometry.boundingSphere.radius > 1);
  geometry.dispose();
});

test("wax tessellation remains bounded for the smallest supported circle", () => {
  const geometry = createWaxGeometry({ segments: 24 });
  assert.equal(geometry.getAttribute("position").count, 18 * 25 + 1);
  assert.ok(geometry.index.count > 0);
  geometry.dispose();
});

test("independent shaders declare response and smoke uniforms", () => {
  for (const shader of [flameVertexShader, flameFragmentShader]) {
    assert.match(shader, /uInstability/);
  }
  assert.match(flameVertexShader, /uTilt/);
  assert.match(flameFragmentShader, /uAlive/);
  assert.match(glowFragmentShader, /uAlive/);
  assert.match(smokeVertexShader, /uPixelRatio/);
  assert.match(smokeFragmentShader, /uOpacity/);
});

test("extinction spawns smoke only once and a new impulse remains bounded", () => {
  const renderer = Object.create(CandleRenderer.prototype);
  renderer.state = { extinguished: false };
  renderer.wasExtinguished = false;
  renderer.smokeLife = 0;
  renderer.setState({ extinguished: true });
  assert.equal(renderer.smokeLife, 1);
  renderer.smokeLife = 0.8;
  renderer.setState({ extinguished: true });
  assert.equal(renderer.smokeLife, 0.8);
  renderer.triggerImpulse(100);
  assert.equal(renderer.airPulseStrength, 1.35);
  assert.ok(renderer.impactLife <= 1);
});

test("soft smoke remains finite, fades, and relighting resets all effects", () => {
  const renderer = Object.create(CandleRenderer.prototype);
  const count = 28;
  renderer.state = { extinguished: true };
  renderer.wasExtinguished = true;
  renderer.smokeLife = 1;
  renderer.smokeSeeds = Array.from({ length: count }, (_, i) => ({
    phase: i * 2.39, speed: 0.76, spread: 0.12,
  }));
  renderer.smokeGeometry = new THREE.BufferGeometry();
  renderer.smokeGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  renderer.smokeGeometry.setAttribute("aAge", new THREE.BufferAttribute(new Float32Array(count), 1));
  renderer.smokeUniforms = { uOpacity: { value: 0 } };
  renderer.airMaterial = { opacity: 0.2 };
  renderer.flameUniforms = {
    uAlive: { value: 0 }, uTilt: { value: 0.9 },
    uInstability: { value: 0.8 }, uImpact: { value: 1 },
  };
  renderer.ember = { visible: false };
  renderer.airPulseLife = 0.7;
  renderer.impactLife = 0.8;
  renderer.updateSmoke(0.05, 1.5);
  assert.ok(renderer.smokeGeometry.attributes.position.array.every(Number.isFinite));
  assert.ok(renderer.smokeGeometry.attributes.aAge.array.every((value) => value >= 0 && value <= 1));
  assert.ok(renderer.smokeUniforms.uOpacity.value > 0);
  renderer.reset();
  assert.equal(renderer.smokeUniforms.uOpacity.value, 0);
  assert.equal(renderer.flameUniforms.uAlive.value, 1);
  assert.equal(renderer.airPulseLife, 0);
  assert.equal(renderer.ember.visible, true);
  renderer.smokeGeometry.dispose();
});

test("wax drips remain procedural, bounded and show subtle nonuniform colour", () => {
  const geometry = createWaxGeometry();
  const positions = geometry.getAttribute("position");
  const colours = geometry.getAttribute("color");
  const ringSize = 73;
  const ring = 11;
  const radii = [];
  const reds = [];
  for (let i = ring * ringSize; i < (ring + 1) * ringSize; i += 1) {
    radii.push(Math.hypot(positions.getX(i), positions.getZ(i)));
    reds.push(colours.getX(i));
  }
  assert.ok(Math.max(...radii) - Math.min(...radii) > 0.028, "soft raised drips should break the uniform cylinder");
  assert.ok(Math.max(...reds) - Math.min(...reds) > 0.014, "coloured wax should not be flat");
  assert.ok([...colours.array].every(Number.isFinite));
  assert.ok([...colours.array].every((c) => c >= 0 && c <= 1));
  geometry.dispose();
});

test("crossed flame layers preserve response, blue base and relight uniforms", () => {
  assert.match(flameVertexShader, /uLayer/);
  assert.match(flameVertexShader, /uPhase/);
  assert.match(flameFragmentShader, /rightBias/);
  assert.match(flameFragmentShader, /whiteCore/);
  assert.match(flameFragmentShader, /uLayer/);
  assert.match(flameFragmentShader, /uAlive/);
  const renderer = Object.create(CandleRenderer.prototype);
  renderer.flameUniforms = {
    uAlive: { value: 0 }, uTilt: { value: 0.9 },
    uInstability: { value: 0.8 }, uImpact: { value: 1 },
  };
  renderer.floorLightUniforms = { uAlive: { value: 0 } };
  renderer.smokeUniforms = { uOpacity: { value: 0.4 } };
  renderer.airMaterial = { opacity: 0.1 };
  renderer.ember = { visible: false };
  renderer.reset();
  assert.equal(renderer.flameUniforms.uAlive.value, 1);
  assert.equal(renderer.floorLightUniforms.uAlive.value, 1);
  assert.equal(renderer.ember.visible, true);
  assert.equal(renderer.smokeUniforms.uOpacity.value, 0);
});

test("renderer read-only diagnostics are scoped and disposal frees each resource once", () => {
  const counts = { geometry: 0, materialA: 0, materialB: 0, renderer: 0, context: 0, controls: 0, observer: 0, dom: 0 };
  const geometry = { dispose: () => { counts.geometry += 1; } };
  const materialA = { dispose: () => { counts.materialA += 1; } };
  const materialB = { dispose: () => { counts.materialB += 1; } };
  const canvas = { width: 390, height: 620, candleRenderStats: () => ({}) };
  const candle = Object.create(CandleRenderer.prototype);
  candle.trackingBudget = new TrackingRenderBudget();
  candle.renderer = {
    info: { render: { calls: 14, triangles: 3400 }, memory: { geometries: 13, textures: 0 } },
    domElement: canvas,
    shadowMap: { enabled: false },
    getPixelRatio: () => 1.35,
    dispose: () => { counts.renderer += 1; },
    forceContextLoss: () => { counts.context += 1; },
  };
  candle.flameUniforms = { uAlive: { value: 1 } };
  candle.scene = {
    traverse: (visit) => {
      visit({ geometry, material: [materialA, materialB] });
      visit({ geometry, material: materialA });
    },
  };
  candle.resizeObserver = { disconnect: () => { counts.observer += 1; } };
  candle.controls = { dispose: () => { counts.controls += 1; } };
  candle.container = { replaceChildren: () => { counts.dom += 1; } };
  candle.raf = null;
  const metrics = candle.getRenderMetrics();
  assert.equal(metrics.drawCalls, 14);
  assert.equal(metrics.pixelRatio, 1.35);
  assert.equal(metrics.shadowMapEnabled, false);
  assert.equal(metrics.flameAlive, 1);
  assert.equal(metrics.trackingBudget, "off");
  candle.trackingBudget.setActive(true);
  assert.equal(candle.getRenderMetrics().trackingBudget, "balanced");
  candle.dispose();
  assert.equal(canvas.candleRenderStats, undefined);
  assert.deepEqual(counts, {
    geometry: 1, materialA: 1, materialB: 1,
    renderer: 1, context: 1, controls: 1, observer: 1, dom: 1,
  });
});


test("default camera keeps tray and bent flame within the four verified viewports", () => {
  const points = [];
  // Tray lower rim and conservative envelope for the core and displaced flame tip.
  for (let i = 0; i < 64; i += 1) {
    const a = i * Math.PI * 2 / 64;
    points.push(new THREE.Vector3(.84 * Math.cos(a), -1.195, .84 * Math.sin(a)));
  }
  for (const x of [-.9, .9]) for (const y of [1.34, 2.68])
    for (const z of [-.3, .3]) points.push(new THREE.Vector3(x, y, z));
  for (const aspect of [336/589, 366/589, 1094/639, 1094/758]) {
    const camera = createCandleCamera(aspect);
    for (const point of points) {
      const p = point.clone().project(camera);
      assert.ok(Math.abs(p.x) < .94 && Math.abs(p.y) < .94,
        "default camera should leave a screen margin at aspect " + aspect);
      assert.ok(p.z > -1 && p.z < 1);
    }
  }
});

test("visual decay is independent of 20, 30, 60 and 120 fps for equal elapsed time", () => {
  for (const fps of [20, 30, 60, 120]) {
    let value = 1, tilt = 0;
    for (let i = 0; i < fps; i++) {
      value = approachVisual(value, 0, 14, 1/fps);
      tilt = approachVisual(tilt, -0.82, 17, 1/fps);
    }
    assert.ok(Math.abs(value - Math.exp(-14)) < 1e-10);
    assert.ok(Math.abs(tilt - (-0.82 + 0.82*Math.exp(-17))) < 1e-10);
  }
});

test("extinction captures signed deflection and direct relight clears residual smoke", () => {
  const renderer = Object.create(CandleRenderer.prototype);
  renderer.state = { extinguished: false, tilt: 0 };
  renderer.wasExtinguished = false;
  renderer.smokeLife = 0;
  renderer.smokeUniforms = { uOpacity: { value: 0.4 } };
  renderer.smoke = { visible: true };
  renderer.setState({ tilt: -0.8, extinguished: true });
  assert.equal(renderer.smokeDirection, -0.8);
  assert.equal(renderer.smokeLife, 1);
  renderer.setState({ instability: 0.6 });
  assert.equal(renderer.smokeDirection, -0.8);
  renderer.setState({ extinguished: false });
  assert.equal(renderer.smokeLife, 0);
  assert.equal(renderer.smokeUniforms.uOpacity.value, 0);
  assert.equal(renderer.smoke.visible, false);
  renderer.setState({ extinguished: true, tilt: 0.7 });
  assert.equal(renderer.smokeDirection, 0.7);
});

test("smoke waits for flame collapse and the 46 degree framing stays unchanged", () => {
  const renderer = Object.create(CandleRenderer.prototype);
  renderer.smokeLife = 1;
  renderer.flameUniforms = { uAlive: { value: 0.5 } };
  renderer.smokeUniforms = { uOpacity: { value: 0.4 } };
  renderer.smoke = { visible: true };
  renderer.updateSmoke(0.05, 0.2);
  assert.equal(renderer.smokeLife, 1);
  assert.equal(renderer.smokeUniforms.uOpacity.value, 0);
  assert.equal(renderer.smoke.visible, false);
  assert.equal(createCandleCamera().fov, 46);
  assert.match(flameVertexShader, /uHalfHeight/);
  assert.match(flameFragmentShader, /darkFoot/);
});

test("wax seam normals match and invalid tessellation stays bounded", () => {
  for (const segments of [72, NaN, Infinity, 10000]) {
    const geometry = createWaxGeometry({ segments });
    const count = segments === 10000 ? 96 : 72;
    const normals = geometry.getAttribute("normal");
    for (let ring = 0; ring < 18; ring++) {
      const a = ring*(count+1), b = a+count;
      assert.equal(normals.getX(a), normals.getX(b));
      assert.equal(normals.getY(a), normals.getY(b));
      assert.equal(normals.getZ(a), normals.getZ(b));
    }
    assert.ok([...normals.array].every(Number.isFinite));
    assert.ok(geometry.getAttribute("position").count <= 1750);
    geometry.dispose();
  }
});

test("visual detail only reduces supplemental sheets on existing tracking tiers", () => {
  assert.deepEqual(["off","high","balanced","low","minimum"].map(flameShellCount), [2,2,1,0,0]);
  const renderer = Object.create(CandleRenderer.prototype);
  renderer.trackingBudget = new TrackingRenderBudget();
  renderer.flameShells = [{visible:true},{visible:true}];
  renderer.applyVisualDetail();
  assert.deepEqual(renderer.flameShells.map(s=>s.visible),[true,true]);
  renderer.trackingBudget.setActive(true);
  for (const [index,expected] of [[1,[true,false]],[2,[false,false]],[3,[false,false]],[0,[true,true]]]) {
    renderer.trackingBudget.index=index;
    renderer.applyVisualDetail();
    assert.deepEqual(renderer.flameShells.map(s=>s.visible),expected);
  }
  renderer.trackingBudget.setActive(false);
  renderer.applyVisualDetail();
  assert.deepEqual(renderer.flameShells.map(s=>s.visible),[true,true]);
});

test("single-sheet optical depth stays finite at the silhouette and preserves wick/relight inputs", () => {
  for (const y of [0,.25,.5,.75,1]) {
    let previous=1;
    for(let i=0;i<=100;i++){
      const x=i/100*1.07;
      const chord=Math.sqrt(Math.max(0,1-(x/1.07)**2));
      const opacity=1-Math.exp(-chord*(1.65+.65*Math.sin(Math.PI*y)));
      assert.ok(Number.isFinite(opacity)&&opacity>=0&&opacity<=1);
      assert.ok(opacity<=previous+1e-12);
      previous=opacity;
    }
    assert.ok(previous<1e-7);
  }
  assert.match(flameFragmentShader,/opticalDepth/);
  assert.match(flameFragmentShader,/uAlive/);
  assert.match(flameVertexShader,/uHalfHeight/);
});

test("smoke plume has exact wick root, coherent nearby particles and signed drift",()=>{
  const seed={phase:1.2,spread:.18,speed:.9}, out=new Float64Array(9);
  smokePosition(0,3,1,seed,out,0);
  assert.deepEqual(Array.from(out.slice(0,3)),[-.015,1.346,.018]);
  for(const a of [.1,.4,.7,1]){
    smokePosition(a,3,1,seed,out,0);
    smokePosition(a,3,-1,seed,out,3);
    smokePosition(a,3,1,{...seed,phase:2.4},out,6);
    assert.ok(Array.from(out).every(Number.isFinite));
    assert.ok(Math.abs(out[0]-out[3]-.64*a*a)<1e-12);
    assert.equal(out[1],out[4]);
    assert.ok(Math.hypot(out[0]-out[6],out[2]-out[8])<=.2*a*a);
  }
});
test("longitudinal profile is computed per vertex and interpolated in fragment",()=>{
  assert.match(flameVertexShader,/varying vec4 vFlameProfile/);
  assert.match(flameVertexShader,/vFlameProfile = vec4/);
  assert.match(flameFragmentShader,/varying vec4 vFlameProfile/);
  assert.match(flameFragmentShader,/chord \* vFlameProfile\.w/);
  assert.doesNotMatch(flameFragmentShader,/sin\(uTime \* 5\.6/);
});

test("smoke has a continuous onset, bounded age and a finite fade-out",()=>{
  assert.equal(smokeOpacityAt(0),0);
  assert.equal(smokeOpacityAt(1),0);
  assert.ok(smokeOpacityAt(.2)>.4);
  assert.ok(smokeOpacityAt(.8)<smokeOpacityAt(.4));
  for(let i=0;i<28;i++){
    assert.equal(smokeAge(0,i,28),0);
    assert.equal(smokeAge(1,i,28),1);
    let last=0;
    for(let n=0;n<=100;n++){
      const a=smokeAge(n/100,i,28);
      assert.ok(a>=last&&a<=1);
      last=a;
    }
  }
  assert.ok(smokeAge(.2,0,28)>smokeAge(.2,27,28));
});
test("wax seam is exact for positions and colours with unchanged topology",()=>{
  for(const segments of [24,72,96]){
    const geometry=createWaxGeometry({segments});
    for(const key of ["position","color"]){
      const a=geometry.getAttribute(key);
      for(let ring=0;ring<18;ring++){
        const i=ring*(segments+1),j=i+segments;
        assert.deepEqual([a.getX(i),a.getY(i),a.getZ(i)],[a.getX(j),a.getY(j),a.getZ(j)]);
      }
    }
    assert.equal(geometry.index.count/3,35*segments);
    geometry.dispose();
  }
});
test("compact smoke kernel stays finite and monotonically fades toward sprite edge",()=>{
  let last=1;
  for(let i=0;i<=100;i++){
    const r=i/200;
    const a=Math.max(0,1-4*r*r)**4;
    assert.ok(Number.isFinite(a)&&a<=last&&a>=0);
    last=a;
  }
  assert.equal(last,0);
  assert.doesNotMatch(smokeFragmentShader,/exp\(|length\(/);
});

test("accessory LOD reduces only tray topology and restores high/off without leaks",()=>{
 const r=Object.create(CandleRenderer.prototype);
 r.trackingBudget=new TrackingRenderBudget();
 r.flameShells=[{visible:true},{visible:true}];
 r.tray={geometry:new THREE.CylinderGeometry(.80,.84,.11,64)};
 r.trayRim={geometry:new THREE.TorusGeometry(.79,.024,8,64)};
 r.trayDetailKey="64:8";
 const triangles=()=> (r.tray.geometry.index.count+r.trayRim.geometry.index.count)/3;
 assert.equal(triangles(),1280);
 assert.deepEqual(["off","high","balanced","low","minimum"].map(trayDetail),[
  {segments:64,tubeSegments:8},{segments:64,tubeSegments:8},{segments:64,tubeSegments:6},{segments:48,tubeSegments:6},{segments:40,tubeSegments:6}
 ]);
 let disposed=0;
 const watch=()=>{r.tray.geometry.addEventListener("dispose",()=>disposed++);r.trayRim.geometry.addEventListener("dispose",()=>disposed++)};
 watch();r.trackingBudget.setActive(true);
 for(const [index,expected] of [[1,1024],[2,768],[3,640],[0,1280]]){
   r.trackingBudget.index=index;r.applyVisualDetail();
   assert.equal(triangles(),expected);
   const current=r.tray.geometry;
   r.applyVisualDetail();assert.equal(r.tray.geometry,current);
   watch();
 }
 assert.equal(disposed,8);
 r.trackingBudget.setActive(false);r.applyVisualDetail();assert.equal(triangles(),1280);
 r.tray.geometry.dispose();r.trayRim.geometry.dispose();assert.equal(disposed,10);
});
