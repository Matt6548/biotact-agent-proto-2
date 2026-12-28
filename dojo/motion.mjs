const airScale=.51, minOutTravel=.73;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
const point=p=>p && Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.visibility>=.65;

// x is in units of the short side, or of the player's shoulder width.
// The game models a screen-space gust, never physical force.
export function sweep(dx,dy,ms,y,air=false,miss=0){
  if(![dx,dy,ms,y,miss].every(Number.isFinite)||ms<0||ms>12000)return null;
  const travel=Math.abs(dx), scale=air?airScale:.21;
  if(travel<scale*.42 || Math.abs(dy)>travel*.85)return null;
  const pace=travel/scale*220/Math.max(82,ms);
  const proximity=clamp(1-Math.hypot(y-.425,miss)*1.55,.36,1);
  const strength=clamp(.52*Math.min(1.6,pace)+.48*Math.min(1.25,travel/scale),.12,1.38)*proximity;
  return {power:strength,sign:Math.sign(dx),delay:Math.round(18+85*(1-proximity)),
    out:miss<=.12&&strength>=.81&&pace>=.8&&travel>=scale*minOutTravel,pace,travel};
}

export class Flame {
  constructor(){this.reset(0)}
  reset(at){this.last=at;this.tilt=0;this.v=0;this.birth=at;this.gust=null;this.out=null}
  push(g,now){
    if(this.out!==null||this.gust?.out)return false;
    this.gust={...g,at:now+g.delay};return true;
  }
  update(now){
    const dt=clamp((now-this.last)/1000,0,.05);this.last=now;
    if(this.gust&&now>=this.gust.at){
      const g=this.gust;this.gust=null;
      this.v=g.sign*g.power*24;
      if(g.out){this.out=now;this.before=this.tilt;this.tilt=g.sign*.97}
    }
    if(this.out===null){
      const n=Math.max(1,Math.ceil(dt/.012)),h=dt/n;
      for(let j=0;j<n;j++){this.v+=(-115*this.tilt-10*this.v)*h;this.tilt=clamp(this.tilt+this.v*h,-.93,.93)}
    }
    const age=this.out===null?0:(now-this.out)/1000;
    return {ignition:clamp((now-this.birth)/185,0,1),heat:this.out===null?1-.28*Math.abs(this.tilt):Math.exp(-age*3),
      tilt:this.tilt,departureTilt:this.out===null?this.tilt:this.before,extinguished:this.out!==null,age};
  }
}

// No image or landmark is persisted. Recalibrate instead of bridging tracking gaps.
export class AirGuide {
  constructor(){this.reset()}
  reset(){this.cal=[];this.active=null;this.last=-Infinity;this.span=0;this.pace=0;this.until=0;this.cross=null;this.fps=0}
  lost(reason){this.active=null;this.cross=null;this.cal=[];this.span=0;return {hint:reason,level:0}}
  read(lm,t,now,light,aspect=1){
    if(![t,now,light,aspect].every(Number.isFinite)||aspect<=0||now<t||now-t>180||t<=this.last)return this.lost('late');
    const gap=t-this.last;this.last=t;
    if(gap>225)this.lost('frame');
    if(gap>0&&gap<=225)this.pace=this.pace?.8*this.pace+.2*gap:gap;
    this.fps=Math.round(1000/(this.pace||50));
    if(light<34)return this.lost('dark');
    if(light>239)return this.lost('bright');
    const a=lm?.[11],b=lm?.[12];
    if(!point(a)||!point(b))return this.lost('frame');
    const span=Math.abs(a.x-b.x);
    if(span<.10)return this.lost('closer');
    if(span>.66)return this.lost('backUp');
    const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
    // Pick once, require a visible elbow, then keep the same arm.
    const supports=k=>point(lm[k])&&point(lm[k-2])&&Math.abs(lm[k].y-cy)<span*aspect*1.1;
    const k=this.active??[15,16].filter(supports).sort((i,j)=>lm[i].y-lm[j].y)[0];
    if(!k||!supports(k))return this.lost('hand');
    this.active=k;
    if(this.span&&Math.abs(span/this.span-1)>.25)return this.lost('frame');
    const wrist=lm[k],elbow=lm[k-2];
    if(!this.span){
      this.cal.push({span,x:(cx-wrist.x)/span,t});
      if(this.cal.length>38)this.cal.shift();
      const xs=this.cal.map(p=>p.x);
      if(Math.max(...xs)-Math.min(...xs)>.24)this.cal=this.cal.slice(-1);
      const level=Math.min(1,(t-this.cal[0].t)/620,this.cal.length/6);
      if(level<1)return {hint:'hold',level};
      this.span=median(this.cal.map(p=>p.span));
      this.noise=clamp((Math.max(...xs)-Math.min(...xs))*.65,.04,.14);
      this.cal=[];
    }
    this.span=.94*this.span+.06*span;
    const p={x:(cx-wrist.x)/this.span,y:(wrist.y-cy)/aspect/this.span,
      elbow:(cx-elbow.x)/this.span,cx,w:wrist.x,t};
    const result={hint:'ready',level:1,x:clamp(.5+p.x*.28,.04,.96),fps:this.fps};
    if(t<this.until){this.cross=null;return result}
    const s=this.cross;
    if(!s||t-s.t>720||Math.abs(p.x-s.prev)>1.05||Math.abs(cx-s.cx)>.22*this.span){
      this.cross={...p,prev:p.x,samples:1};return result;
    }
    s.prev=p.x;s.samples++;
    const dx=p.x-s.x,dy=p.y-s.y;
    if(Math.abs(dx)<this.noise){if(Math.abs(dx)<.018||t-s.t>95)this.cross={...p,prev:p.x,samples:1};return result}
    if(Math.abs(dx)<.32+this.noise||s.samples<3||t-s.t<52)return result;
    if(Math.sign(s.w-wrist.x)!==Math.sign(dx)||Math.abs(s.w-wrist.x)<.27*this.span||
       (p.elbow-s.elbow)*Math.sign(dx)<.045)return result;
    const g=sweep(dx,dy,t-s.t,.425+clamp((p.y-.24)*.26,-.35,.35),true);
    if(!g)return result;
    // At high cadence a fast hand can cross the bend threshold one frame
    // before the travel threshold. Do not lock out the rest of that sweep.
    if(g.pace>=.8&&g.travel<airScale*minOutTravel&&t-s.t<250)return result;
    this.cross=null;this.until=t+435;
    return {...result,g};
  }
}
export function training(step,g){
  if(step===0)return g.out?'softer':'ok';
  if(step===1 && g.sign!==1)return 'right';
  if(step===2 && g.sign!==-1)return 'left';
  return g.out?'ok':'faster';
}
export function duelWinner(a,b){
  if(a.tries!==b.tries)return a.tries<b.tries?1:2;
  return a.ms===b.ms?0:a.ms<b.ms?1:2;
}
