// Visual simulation only. No strike detector, sports score or force estimate.
// x,y are fractions of a video dimension, z is optional world depth.
const seen = p => Number.isFinite(p?.visibility) && p.visibility >= .65 &&
  Number.isFinite(p.x) && p.x >= 0 && p.x <= 1 &&
  Number.isFinite(p.y) && p.y >= 0 && p.y <= 1;

function wrists(frame, aspect) {
  const image = frame.landmarks, world = frame.worldLandmarks;
  const a = image?.[11], b = image?.[12];
  if (!seen(a) || !seen(b) || !Number.isFinite(aspect) || aspect <= 0) return null;
  // Shoulder widths projected into the image. Translation and uniform camera
  // scale cancel. A very small/edge-on baseline amplifies noise.
  const width = Math.hypot(a.x-b.x,(a.y-b.y)/aspect);
  if (width < .08 || Math.abs(b.x-a.x) < .8*width) return null;
  const left = world?.[11], right = world?.[12];
  const span = Math.hypot(left?.x-right?.x,left?.y-right?.y,left?.z-right?.z);
  return [11,12].map(i => {
    const s = image[i], w = image[i+4];
    if (!seen(w)) return null;
    const depth = (world?.[i]?.z-world?.[i+4]?.z)/span;
    const z = span > .12 && Number.isFinite(depth) && Math.abs(depth)<3 ? depth : null;
    return {x:(s.x-w.x)/width,y:(w.y-s.y)/aspect/width,z,width};
  });
}

// Dimensionless artistic gains, not distances in metres.
export const distances = {near:1, middle:.8, far:.56};
const freshMs = 180;

function segment(a,b,dt,prior,side,gain) {
  if (!a || !b) return null;
  const x=b.x-a.x, y=(b.y-a.y)*.55;
  // Depth contributes only when the wrist comes forward relative to the
  // shoulder. A pure retraction cannot extinguish the candle.
  const z = a.z===null || b.z===null ? 0 : Math.max(0,b.z-a.z);
  const step = Math.hypot(x,y,z);
  const speed = step/dt;
  if (speed<.22 || speed>9 || step>1.2) return null;
  const direction = Math.abs(x)>=Math.max(Math.abs(y),z) ? Math.sign(x) : side;
  const dot = prior ? (x*prior.x+y*prior.y+z*prior.z)/(step*prior.step) : 0;
  const continuation = dot>.5 && direction===prior?.direction ? prior : null;
  // The virtual wick sits slightly below shoulder level. A squared speed
  // response saturates. Integrate in seconds, never per render or frame count.
  const vertical = ((a.y+b.y)/2-.3)/.86;
  const offset = b.pointer ? (b.x*.45-.5)/.31 : 0;
  const alignment = Math.exp(-vertical*vertical-offset**4);
  const scaled = (speed-.22)/2.1;
  const drive = gain*alignment*(1-Math.exp(-scaled*scaled));
  const flow = drive+((continuation?.flow??0)-drive)*Math.exp(-dt/.14);
  const travel = (continuation?.travel??0)+step;
  const duration = (continuation?.duration??0)+dt;
  // A small shoulder baseline magnifies image jitter. Require net displacement
  // (including a small image-space floor), not the sum of noisy steps.
  const origin=continuation?.origin??a;
  const across=Math.hypot(b.x-origin.x,.55*(b.y-origin.y));
  const lateral=across>=Math.max(.15,.024/Math.min(origin.width,b.width));
  // Two spurious depth readings can resemble a full reach with perfectly
  // stationary 2D points. Depth alone needs three consecutive forward steps.
  const forward=z>0 ? (continuation?.forward??0)+1 : 0;
  const depth=forward>=3 && origin.z!==null && b.z-origin.z>=.4;
  const visible=!!continuation && (lateral || depth);
  const out=visible && duration>=.12 && travel>=.5 && flow>=.5;
  return {x,y,z,step,direction,travel,duration,flow,out,visible,origin,forward};
}

export class AirFlow {
  constructor() { this.reset(); }
  reset() {
    this.last = null;
    this.segments = [];
    this.latest = null;
    this.peak = 0;
    this.peakAt = -Infinity;
    this.newest = -Infinity;
  }
  sample(frame, now, aspect, distance) {
    return this.observe(wrists(frame,aspect),frame.timestampMs,now,distance);
  }

  // Direct manipulation is separate from Pose. Crossing 45% of the stage
  // is one virtual shoulder width. The wick sits around 40% of stage height.
  pointer(x,y,t,distance) {
    const p={x:x/.45,y:.3+(y-.4)*2.6,z:null,width:1,pointer:true};
    return this.observe([p,null],t,t,distance);
  }

  observe(points,t,now,distance) {
    const valid = Number.isFinite(t) && Number.isFinite(now) &&
      t>this.newest && t<=now && now-t<=freshMs;
    if (!valid) {
      this.last = this.latest = null;
      this.segments = [];
      return "late";
    }
    this.newest = t;
    const gap = t-this.last?.t;
    const gain = distances[distance];
    this.segments = points && gap<=freshMs && Number.isFinite(gain)
      ? points.map((p,i)=>segment(this.last.points[i],p,gap/1000,this.segments[i],i ? 1 : -1,gain))
      : [];
    this.last = points ? {t,points} : null;
    // Two hands cannot be added together to produce an extinction.
    const best = this.segments.filter(s=>s?.visible).sort((a,b)=>Number(b.out)-Number(a.out)||b.flow-a.flow)[0];
    this.latest = best ? {flow:best.flow,direction:best.direction,out:best.out,at:now} : null;
    if (best && (best.flow>=this.peak || now-this.peakAt>1800)) {
      this.peak=best.flow;
      this.peakAt=now;
    }
    if (!points) return "shoulders";
    if (!points.some(Boolean)) return "wrist";
    return gap>freshMs ? "gap" : "ready";
  }
}

// Integrate only the visible flame between observations. A render tick can
// never create a new gust, extend a gesture or cause extinction.
export class AirCandle {
  constructor() { this.reset(); }
  reset() {
    this.tilt=0;
    this.velocity=0;
    this.at=null;
    this.outAt=null;
    this.direction=0;
  }
  update(now, gust) {
    if (this.outAt===null && gust?.out && now>=gust.at && now-gust.at<=freshMs) {
      this.outAt=now;
      this.direction=gust.direction;
    }
    if (this.outAt!==null) return {extinguished:true,tilt:this.direction,instability:0,flow:0};
    const age = now-gust?.at;
    const flow = age>=0 && age<=freshMs ? gust.flow*Math.exp(-Math.max(0,age-80)/110) : 0;
    const target = flow ? gust.direction*Math.tanh(flow*2.25) : 0;
    const dt = Math.max(0,Math.min(.15,(now-(this.at??now))/1000));
    this.at=now;
    const steps=Math.max(1,Math.ceil(dt*120)), h=dt/steps;
    for (let i=0;i<steps;i++) {
      this.velocity+=(20*20*(target-this.tilt)-2*.64*20*this.velocity)*h;
      this.tilt+=this.velocity*h;
    }
    return {extinguished:false,tilt:Math.max(-1,Math.min(1,this.tilt)),
      instability:Math.min(1,flow+.014*Math.abs(this.velocity)),flow};
  }
}

// Same path, different traversal time. Used for camera-free comparisons only.
export function demoFrame(index,steps,timestampMs) {
  const landmarks=[];
  const mix = (1-Math.cos(Math.PI*index/steps))/2;
  landmarks[11]={x:.64,y:.39,visibility:1};
  landmarks[12]={x:.36,y:.39,visibility:1};
  landmarks[15]={x:.70-.28*mix,y:.39+.3*.28*16/9,visibility:1};
  return {landmarks,timestampMs};
}
