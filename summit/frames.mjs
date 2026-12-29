// Keep just one source notification while the worker is busy, never a bitmap.
// A repeated display frame cannot contribute twice to measured throughput.
export class FrameGate {
  constructor(){this.last=-1;this.pending=null;this.busy=false;this.sent=-Infinity}
  see(id,at){
    if(!Number.isFinite(id)||id<=this.last)return;
    this.last=id;this.pending={id,at};
  }
  take(now){
    if(this.busy||!this.pending||now-this.sent<25)return null;
    const frame=this.pending;this.pending=null;
    if(now-frame.at>12)return null;
    this.busy=true;this.sent=now;return frame;
  }
  release(cost=0){
    this.busy=false;
    // On a slow detector, yield the remainder of this frame to the UI.
    if(cost>60)this.pending=null;
  }
  reset(){this.pending=null}
}

