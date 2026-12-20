import {AirFlow} from "../air/flow.js";

// Pointer packets may arrive only 2–8 ms apart. Keep the last accepted
// observation as the origin. Never invent an intermediate sample or re-send
// a previous impulse. Direction changes still break the segment.
export class ScreenSweep {
  flow=new AirFlow();
  last=-Infinity;
  point=null;
  sign=0;
  reset(){
    this.last=-Infinity;
    this.point=null;
    this.sign=0;
    this.flow.reset();
  }
  move(x,y,stamp,now){
    if(![x,y,stamp,now].every(Number.isFinite) || stamp>now || now-stamp>180 ||
       (this.point && stamp<=this.point.stamp)){
      this.reset();
      return null;
    }
    if(this.point){
      const direction=Math.sign(x-this.point.x);
      if(direction && this.sign && direction!==this.sign)this.reset();
      if(direction)this.sign=direction;
    }
    this.point={x,stamp};
    if(stamp-this.last<24)return null;
    this.last=stamp;
    this.flow.pointer(x,y,stamp,"middle");
    return this.flow.latest;
  }
}
