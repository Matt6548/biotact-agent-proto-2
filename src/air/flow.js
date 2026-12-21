// Visual simulation only. No strike detector, sports score or force estimate.
import {wrists,ambiguousTurn} from "./body.js";

// Dimensionless artistic gains, not distances in metres.
export const distances = {near:1, middle:.8, far:.56};
export const freshMs = 180;

// At sparse cadence the next frame may arrive too late for confirmation.
// A measured lateral wrist step can start a small lean if its elbow also
// moves and the image agrees. Reject tracking jumps and inconsistent spans.
// This branch never extends a segment, fills a gap or authorises extinction.
function supportedSweep(a,b,x,dt) {
  if (dt<.07 || !Number.isFinite(a.elbowX) || !Number.isFinite(b.elbowX)) return false;
  if (Math.min(a.forearm,b.forearm)<.2 || Math.max(a.forearm,b.forearm)>1.5) return false;
  const width=Math.min(a.width,b.width);
  if (Math.abs(x)<Math.max(.15,.024/width)) return false;
  const elbowRatio=(b.elbowX-a.elbowX)/x;
  const imageShift=(b.imageX-a.imageX)*Math.sign(x)*width;
  return elbowRatio>=.2 && elbowRatio<=1.2 && imageShift>=.024 &&
    Math.abs(a.forearm-b.forearm)<=.1*Math.max(a.forearm,b.forearm);
}

function segment(a,b,dt,prior,side,gain) {
  // Never compare two different coordinate frames across a dropout.
  if (!a || !b || a.basis!==b.basis || a.sign!==b.sign || (a.z===null)!==(b.z===null)) return null;
  // A forearm cannot change length during a step. Reject gross tracking
  // jumps when both elbow observations are available, never require an elbow.
  if (a.forearm!=null && b.forearm!=null &&
      Math.abs(a.forearm-b.forearm)>.4*Math.max(a.forearm,b.forearm)) return null;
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
  const preview=!prior && Math.abs(x)>=Math.max(Math.abs(y),z) && supportedSweep(a,b,x,dt);
  return {x,y,z,step,direction,travel,duration,flow,out,visible,origin,forward,preview};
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
    this.segments = points && gap<=freshMs && Number.isFinite(gain) &&
      !ambiguousTurn(this.last.points,points)
      ? points.map((p,i)=>segment(this.last.points[i],p,gap/1000,this.segments[i],i ? 1 : -1,gain))
      : [];
    this.last = points ? {t,points} : null;
    // Two hands cannot be added together to produce an extinction.
    let best=null, cue=null;
    for (const s of this.segments) {
      if (s?.visible && (!best || s.out>best.out || (s.out===best.out && s.flow>best.flow))) best=s;
      if (s?.preview && (!cue || s.flow>cue.flow)) cue=s;
    }
    // Keep the full segment untouched for subsequent temporal confirmation.
    if (!best && cue) best={...cue,flow:Math.min(.14,cue.flow),out:false};
    this.latest = best ? {flow:best.flow,direction:best.direction,out:best.out,at:now,
      travel:best.travel,duration:best.duration} : null;
    if (best && (best.flow>=this.peak || now-this.peakAt>1800)) {
      this.peak=best.flow;
      this.peakAt=now;
    }
    if (!points) return "shoulders";
    if (!points.some(Boolean)) return "wrist";
    return gap>freshMs ? "gap" : "ready";
  }
}

// The flame is a damped oscillator. Solve each constant load interval exactly.
// The wind envelope is tied to the observation clock, never to render ticks.
const damping=12.8, stiffness=400, omega=Math.sqrt(stiffness-damping**2);
const falloff=age=>Math.exp(-Math.max(0,age-80)/110);
export class AirCandle {
  constructor() { this.reset(); }
  reset(heat=1) {
    this.tilt=0;
    this.velocity=0;
    this.heat=heat;
    this.at=null;
    this.outAt=null;
    this.direction=0;
  }
  integrate(ms,flow,direction) {
    if (ms<=0) return;
    const dt=ms/1000;
    const target=direction*Math.tanh(flow*2.25);
    const x=this.tilt-target, v=this.velocity;
    const decay=Math.exp(-damping*dt), c=Math.cos(omega*dt), s=Math.sin(omega*dt)/omega;
    this.tilt=target+decay*(x*c+(v+damping*x)*s);
    this.velocity=decay*(v*c-(stiffness*x+damping*v)*s);
    // Normalized glow reservoir, not a temperature. Sustained airflow cools
    // the wick more than a short pulse. A sheltered flame recovers slowly.
    const equilibrium=1-.82*flow*flow;
    const tau=equilibrium<this.heat ? 115 : 370;
    this.heat=equilibrium+(this.heat-equilibrium)*Math.exp(-ms/tau);
  }
  update(now,gust) {
    const age=now-gust?.at;
    if (this.outAt===null && gust?.out && age>=0 && age<=freshMs) {
      this.outAt=now;
      this.direction=gust.direction;
    }
    if (this.outAt!==null) return {extinguished:true,tilt:this.direction,instability:0,flow:0,
      heat:this.heat*Math.exp(-(now-this.outAt)/850)};
    let from=this.at??now;
    this.at=now;
    if (gust && age>=0 && from<gust.at+freshMs) {
      this.integrate(gust.at-from,0,0);
      from=Math.max(from,gust.at);
      // Hold 80 ms, then use ten fixed 10 ms loads through the freshness
      // limit, splitting the last one if a new observation arrives early.
      for(let end=80;end<=freshMs && from<now;end+=10) {
        const until=Math.min(now,gust.at+end);
        if(until<=from) continue;
        this.integrate(until-from,gust.flow*falloff(end-5),gust.direction);
        from=until;
      }
    }
    this.integrate(now-from,0,0);
    const flow=age>=0 && age<=freshMs ? gust.flow*falloff(age) : 0;
    return {extinguished:false,tilt:Math.max(-1,Math.min(1,this.tilt)),heat:this.heat,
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
