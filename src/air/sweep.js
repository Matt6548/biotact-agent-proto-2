// Local coaching for direct gestures. Never drives the wick or a score.
// Retain a bounding interval and two outcomes, no path or user identity.
export class SweepCoach {
  constructor(){this.reset();}
  reset(){
    this.bent=false;
    this.out=false;
    this.cancel();
  }
  cancel(){this.attempt=null;}
  begin(x,y,now){
    this.attempt={start:now,left:x,right:x,crossed:false,ended:false,bent:false,arrival:Infinity};
    this.move(x,y);
  }
  move(x,y){
    const a=this.attempt;
    if(!a||a.ended)return;
    a.left=Math.min(x,a.left);
    a.right=Math.max(x,a.right);
    if(Math.abs(x-.5)<.16 && Math.abs(y-.4)<.19)a.crossed=true;
  }
  sent(arrival){
    if(this.attempt)this.attempt.arrival=Math.min(this.attempt.arrival,arrival);
  }
  end(now){
    if(this.attempt){
      this.attempt.ended=true;
      this.attempt.elapsed=now-this.attempt.start;
    }
  }
  read(state,pending,distance,now){
    const a=this.attempt;
    if(!a)return;
    if(state.extinguished){
      this.cancel();
      this.out=true;
      return this.bent?"both":"success";
    }
    // Ignore residual tilt left by a previous wave until this one arrives.
    if(now>=a.arrival && Math.abs(state.tilt)>.05)a.bent=true;
    if(!a.ended || pending || (Number.isFinite(a.arrival) && now-a.arrival<100))return;
    // Wait for the last actually delivered puff before giving advice.
    this.cancel();
    if(a.bent){
      this.bent=true;
      return this.out?"both":distance==="far"?"distant":"lean";
    }
    if(a.right-a.left<.24)return "short";
    if(!a.crossed)return "aim";
    return a.elapsed<180?"rush":"short";
  }
}
