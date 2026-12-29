import {drag} from './engine.mjs';

// Track the sampled path independently of the short-lived visual trail.
// Only the closest point to the wick's centre line and the two ends are needed.
export class Stroke {
  constructor(point,v){
    this.view=v;
    this.a=this.prev=point;
    this.best=Infinity;
    this.motionStart=point.at;
    this.moving=false;
    this.mark=point;
    this.add(point);
  }
  add(b){
    const {x,mid,w,h}=this.view,unit=Math.min(w,h);
    const a=this.prev;
    if(b.at<a.at)return;
    const dx=b.x-a.x;
    const u=dx===0?1:Math.min(1,Math.max(0,(x-a.x)/dx));
    const dist=Math.abs(a.x+dx*u-x);
    const y=a.y+(b.y-a.y)*u;
    if(dist<this.best||dist===this.best&&Math.abs(y-mid)<Math.abs(this.y-mid)){
      this.best=dist;this.y=y;
    }
    // Trim only stationary holds at either end. Slow continuous movement
    // keeps its duration. Never infer an unobserved speed from two points.
    if(Math.hypot(b.x-this.mark.x,b.y-this.mark.y)>=unit*.009){
      if(!this.moving&&this.prev.at-this.a.at>160&&this.prev!==this.a)
        this.motionStart=this.prev.at;
      this.moving=true;
      this.mark=b;
    }
    this.prev=b;
  }
  finish(b){
    this.add(b);
    const {a,view:v}=this;
    const dx=b.x-a.x,dy=b.y-a.y;
    const offset=v.w/2-v.x;
    const end=this.moving&&b.at-this.mark.at>160?this.mark.at:b.at;
    const start=this.motionStart;
    const time=end-start<55&&b.at-a.at>160?b.at-a.at:end-start;
    // Preserve the end-to-end horizontal check, replacing the inferred
    // intersection height with the observed height on the actual path.
    const raw=drag({...a,x:a.x+offset,at:0},{...b,x:b.x+offset,at:time},v);
    if(!raw.g)return raw;
    const u=Math.min(1,Math.max(0,(v.x-a.x)/(dx||1)));
    const y0=this.y-dy*u;
    return drag({x:a.x+offset,y:y0,at:0},{x:b.x+offset,y:y0+dy,at:time},v);
  }
}
