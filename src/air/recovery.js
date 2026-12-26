import {freshMs} from "./flow.js";

// Advice only. Keep a short-lived edge category, never a pose or a gesture.
// The preview is mirrored. Raw x near 1 is on the viewer's left.
export class WristRecovery {
  constructor(){this.reset();}
  reset(){
    this.key=null;
    this.previous=this.seen=-Infinity;
    this.misses=0;
  }
  observe(status,t,points,landmarks){
    if(!Number.isFinite(t)||t<=this.previous||!["ready","wrist"].includes(status)){
      this.reset();
      return status;
    }
    if(t-this.previous>freshMs)this.reset();
    this.previous=t;
    if(status==="ready"){
      this.misses=0;
      this.seen=t;
      const hand=points[0]&&points[1]?null:landmarks[points[0]?15:16];
      this.key=!hand?null:hand.y<.12?"lowerHand":hand.y>.88?"liftHand":
        hand.x<.12?"moveLeft":hand.x>.88?"moveRight":null;
    }else if(this.key && ++this.misses>=2 && t-this.seen<=850){
      return this.key;
    }
    return status;
  }
}
