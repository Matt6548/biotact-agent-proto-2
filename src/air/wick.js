import { AirCandle } from "./flow.js";

// Artistic travel times in milliseconds. Keep arrival time independent of the
// rendering cadence, including when the whole puff passes between two draws.
const transit = {near:24,middle:55,far:115};

// Screen response only. Give subtle motion more room on a phone without
// changing the oscillator, the measured flow or the decision to go out.
export function flameBend({tilt,extinguished,departureTilt=tilt},age) {
  if (extinguished) {
    // A final gust bends the tongue away from its actual previous position.
    const t=Math.min(1,age/.065);
    tilt=departureTilt+(tilt-departureTilt)*t*(2-t);
  }
  return tilt*(1+.54*(1-Math.abs(tilt)));
}

export class Wick {
  constructor() {
    this.candle=new AirCandle();
    this.reset();
  }
  get outAt() { return this.candle.outAt; }
  reset(now) {
    this.litAt=this.outAt!==null && Number.isFinite(now) ? now : -Infinity;
    const ember=this.litAt===now ? this.candle.update(now,null) : null;
    // On manual relight, already emitted smoke floats away for a moment.
    // Never restart a plume on an ordinary reset or the 3 s auto-relight.
    const elapsed=ember ? now-this.outAt : 0;
    this.trail=elapsed>55 && elapsed<3000
      ? {start:this.outAt,direction:ember.tilt,emitted:elapsed/1000} : null;
    this.departureTilt=0;
    const residual=ember?.heat??1;
    this.candle.reset(residual);
    if (this.litAt===now) this.candle.at=now;
    this.pending=[];
    this.wind=null;
  }
  send(gust,now,distance) {
    if (this.outAt!==null || !gust) return;
    if (!Number.isFinite(gust.at) || !Number.isFinite(now) || now<gust.at || now-gust.at>180 ||
        !(gust.flow>=0 && gust.flow<=1) || Math.abs(gust.direction)!==1) return;
    // Travel is shorter for a stronger gust. A following gust may join,
    // but cannot pass one already en route. Only a real sample can be queued.
    const flight=Math.round(transit[distance]*1.4/(.85+gust.flow));
    if (!Number.isFinite(flight)) return;
    const at=Math.max(now+flight,this.pending.at(-1)?.at??0);
    this.pending.push({...gust,at});
    return at-now;
  }
  draw(now) {
    while (this.pending.length && this.pending[0].at<=now) {
      const incoming=this.pending.shift();
      const before=this.candle.update(incoming.at,this.wind);
      this.wind=incoming;
      const after=this.candle.update(incoming.at,incoming);
      if (!before.extinguished && after.extinguished) this.departureTilt=before.tilt;
    }
    const state=this.candle.update(now,this.wind);
    const progress=Math.min(1,Math.max(0,(now-this.litAt)/380));
    state.ignition=1-(1-progress)**3;
    if (state.extinguished) state.departureTilt=this.departureTilt;
    else if (this.trail && progress<1) state.trail={
      direction:this.trail.direction,age:(now-this.trail.start)/1000,
      emitted:this.trail.emitted,release:progress
    };
    return state;
  }
}
