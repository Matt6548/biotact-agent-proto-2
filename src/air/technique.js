// The film samples a rig, never camera landmarks. Distances are stage units.
// The two gestures have different intent: an open palm and a short straight.
// A fixed film clock keeps IK, delayed cloth and wick input seekable in either direction.
const {sin,cos,PI,min,max,hypot,tanh}=Math;
export function rise(t,a,b) {
  const u=max(0,min(1,(t-a)/(b-a)));
  return u*u*u*(10+u*(6*u-15));
}
const hold=(t,a,b,c,d)=>rise(t,a,b)*(1-rise(t,c,d));
const beat=(t,centre,width)=>Math.exp(-(((t-centre)/width)**2));
export const strokes=[
  {start:4.48,end:5.24,release:5.61,back:6.38},
  {start:9.235,end:9.495,release:9.603,back:10.09}
];
const styles={
  master:{delay:0,power:1,pace:1,phase:0},
  jade:{delay:.43,power:.89,pace:1.17,phase:1.73},
  rust:{delay:.78,power:.81,pace:1.31,phase:3.58}
};
function drive(t,stroke,pace,lead=0) {
  // The mass starts moving before the fist. On return the elbow folds first.
  const {start,end,release,back}=strokes[stroke];
  const d=stroke ? 1 : 1.75;
  return hold(t,end-(end-start)*pace-lead*d,end-lead*d*.73,
    release+lead*.5,release+(back-release)*pace+lead);
}
export function formAt(time,role="master") {
  const {delay,power,pace,phase}=styles[role];
  const t=time-delay;
  const wave=drive(t,0,pace),strike=drive(t,1,pace);
  const stroke=wave+strike;
  const ready=hold(t,1.42,2.99,11.88,13.68);
  const step=hold(t,1.76,2.52,12.15,12.99);
  const lift=sin(PI*step);
  const guard=hold(t,1.56,2.92,11.58,13.42);
  const coil=hold(t,3.66,4.29,4.3,4.99)*.68+hold(t,7.78,9.03,9.07,9.38);
  const pelvis=power*(.72*drive(t,0,pace,.119)+drive(t,1,pace,.113));
  const chest=power*(.75*drive(t,0,pace,.066)+drive(t,1,pace,.055));
  const recoil=beat(t,9.598,.091)*power;
  const breath=sin(t*2.34+phase)*(.55-.4*stroke);
  const x=-.152+.138*ready+.151*pelvis-.095*coil-.018*recoil-.06*lift;
  const y=.954-.065*ready-.058*pelvis-.032*coil-.052*lift+.01*breath;
  const yaw=-.12-.207*ready-.32*coil+.91*chest-.08*recoil;
  const hipYaw=-.11-.14*ready-.20*coil+.69*pelvis-.03*recoil;
  const lean=.017+.115*chest-.052*coil-.021*recoil+.011*breath;
  const fist=hold(t,7.58,8.38,10.64,11.63);
  const preparation=hold(t,6.24,7.29,8.53,9.33);
  // Approximate centre of each shoulder in stage space after the spine's Y,Z turns.
  function shoulder(s) {
    const u=.002*cos(yaw)+s*.207*sin(yaw);
    return {x:x+u*cos(lean)+.494*sin(lean),y:y+.494*cos(lean)-u*sin(lean),
      z:s*.207*cos(yaw)-.002*sin(yaw)};
  }
  const front=shoulder(1),rear=shoulder(-1);
  const restX=x+.108+.207*guard-.089*coil+.019*preparation-.109*pelvis-.065*(1-coil)*fist;
  const restY=y-.039+.395*guard-.061*coil+.071*preparation;
  const depth=.256+.048*guard+.034*coil;
  const action=power*stroke;
  // Keep the final path nearly horizontal. Smoothly approach the reach limit,
  // retaining a small elbow angle without clipping or changing bone lengths.
  const targetX=restX+(wave*.58+strike*.669)*power;
  const targetY=restY+(1.252-restY)*action+.024*sin(PI*stroke);
  const targetZ=depth+(.119-depth)*action+.015*sin(PI*stroke);
  const length=hypot(targetX-front.x,targetY-front.y,targetZ-front.z);
  const ratio=length<=.57?1:(.57+.072*tanh((length-.57)/.072))/length;
  const wrist={x:front.x+(targetX-front.x)*ratio,
    y:front.y+(targetY-front.y)*ratio,z:front.z+(targetZ-front.z)*ratio};
  return {t,guard,ready,step,lift,coil,pelvis,chest,breath,x,y,yaw,hipYaw,lean,
    wave,strike,stroke,fist,preparation,action,recoil,front,rear,wrist,
    cloth:power*(.66*drive(t-.14,0,pace)+drive(t-.105,1,pace)),
    wind:.64*sin(3.04*t+phase)+.36*sin(5.7*t+phase)};
}
