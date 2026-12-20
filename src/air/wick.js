import { AirCandle } from "./flow.js";

// Artistic travel times in milliseconds. Keep arrival time independent of the
// rendering cadence, including when the whole puff passes between two draws.
const transit = {near:24,middle:55,far:115};

export class Wick {
  constructor() {
    this.candle=new AirCandle();
    this.reset();
  }
  get outAt() { return this.candle.outAt; }
  reset(now) {
    this.litAt=this.outAt!==null && Number.isFinite(now) ? now : -Infinity;
    this.candle.reset();
    this.pending=[];
    this.wind=null;
  }
  send(gust,now,distance) {
    if (this.outAt!==null || !gust) return;
    const at=now+transit[distance];
    if (!Number.isFinite(at) || now<gust.at || now-gust.at>180) return;
    this.pending.push({...gust,at});
  }
  draw(now) {
    while (this.pending.length && this.pending[0].at<=now) {
      const incoming=this.pending.shift();
      this.candle.update(incoming.at,this.wind);
      this.wind=incoming;
      this.candle.update(incoming.at,incoming);
    }
    const state=this.candle.update(now,this.wind);
    const progress=Math.min(1,Math.max(0,(now-this.litAt)/380));
    state.ignition=1-(1-progress)**3;
    return state;
  }
}
