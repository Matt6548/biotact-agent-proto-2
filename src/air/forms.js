// Procedural figures for the courtyard. All poses derive from scene time.
import {formAt} from "./technique.js";
const {PI, sin, cos, max, min, sqrt, hypot, exp} = Math;
const tau = 2 * PI;
const lerp = (a,b,u) => a+(b-a)*u;
const ease = x => (x=min(1,max(0,x)), x*x*(3-2*x));
const bell = x => exp(-x*x);
const ink = "#090f18";
const rim = "#ffc979";
function brush(c) {
  return (d,fill,edge,width=1)=>{
    const p = new Path2D(d);
    if(fill) {c.fillStyle=fill; c.fill(p);}
    if(edge) {c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}
  };
}
function disc(c,x,y,r,color,ry=r) {
  c.beginPath(); c.ellipse(x,y,r,ry,0,0,tau);
  c.fillStyle=color;c.fill();
}
function shade(g,...stops) {
  stops.forEach(([where,color])=>g.addColorStop(where,color));
  return g;
}

// A short form in two passes. Set the palm by reach, solve the two-bone
// elbow in local space. Weight transfers across two grounded feet before
// the hand arrives, and the free hems follow with a phase delay.
function form(c,time,role,space) {
  const path=brush(c);
  const lead=role===0, jade=role===1;
  const pose=formAt(time,["master","jade","rust"][role]);
  const {t}=pose;
  // A narrow terrace calls for compact forms with the palms closer to the chest.
  const breadth=lead ? 1 : lerp(.21,jade ? .84 : .69,space);
  const push=.79*pose.wave+pose.strike,weight=pose.pelvis,cloth=pose.cloth,
        draw=pose.coil,
        settle=ease((t-1)/2.5)*(1-ease((t-11.65)/2.25)),
        lift=ease((t-1.32)/2.36)*(1-ease((t-11.15)/2.22)),
        breath=sin(time*1.72+role*2.13),wind=sin(time*2.7)+.4*sin(time*4.65+role),
        lean=.022+(.116*weight-.067*draw)*breadth,
        shift=(weight*49-draw*22)*breadth,
        open=44+58*breadth,
        hipY=-201+(settle*20+weight*18)*breadth+breath*1.6,
        hipX=shift-8-26*(1-settle)*breadth,
        advance=ease((t-1.73)/1.24)*(1-ease((t-11.87)/1.38)),
        front=open+8-101*breadth*(1-advance),back=-open,
        step=sin(PI*advance)*(19+5*breadth);
  const edge=lead?"#c79a60":"#a89978",lit=lead?"#ffdf93":"#e9ce99";
  const mid=lead?"#29394b":jade?"#2c4b4c":"#453f4a";
  const dark=lead?"#101f34":jade?"#142d34":"#222032";
  const backlit=lead?"#997958":"#6e6764";
  const light=lead?"#586579":jade?"#688683":"#806f72";
  const belt=lead?"#8f3522":jade?"#857459":"#7b6758";
  const shadow=lead?"#481920":jade?"#3e3830":"#453033";
  const flare=lead?"#df6a36":"#b39668";
  const floor=c.createRadialGradient(0,0,0,0,0,1);
  floor.addColorStop(0,"#020819c2");floor.addColorStop(1,"#03071500");
  c.save();c.scale(1.8*open,12);c.fillStyle=floor;c.fillRect(-1,-1,2,2);c.restore();
  // Loose trousers, lower legs and slippers in fixed contact with the stone.
  function leg(side,foot,high) {
    const x=hipX+side*21,y=hipY-1,h=-high;
    // The spread into the stance lifts the leading foot. Do not drag it
    // when shifting weight. The rear knee bends toward the camera.
    const ankle=foot-5;
    const dx=ankle-x,dy=h-23-y,d=hypot(dx,dy);
    const bend=sqrt(max(0,103*103-d*d/4))*(side>0 ? .69 : .37);
    const knee=(ankle+x)/2+bend*dy/d;
    const ky=(h-23+y)/2-bend*dx/d;
    if(!high) disc(c,foot+8,1,38,"#040811a6",3);
    const fabric=shade(c.createLinearGradient(knee-41,0,knee+28,0),
      [0,"#080f19"],[.33,dark],[.76,mid],[1,"#0b121d"]);
    path(`M${x-32} ${y-12} Q${knee-44} ${ky-23} ${knee-30} ${ky+15}
      L${ankle-18} ${h-45} l5 9 -1 7 6 3 -1 17 23 0 -3 -18 7 -8 -1 -5
      Q${knee+33} ${ky+16} ${knee+29} ${ky-5} Q${knee+22} ${ky-32} ${x+22} ${y-21}Z`,fabric);
    if(side<0) {
      path(`M${ankle-16} ${h-42} Q${knee-42} ${ky-43} ${x} ${y-8}
        L${x+20} ${y} Q${knee+34} ${ky+21} ${ankle+15} ${h-27}Z`,fabric);
    }
    path(`M${knee-2} ${ky}Q${ankle} ${h-27} ${ankle-16} ${h-49} Q${knee-2} ${ky+24} ${knee-2} ${ky}`,mid);
    path(`M${knee+17} ${ky-21} Q${knee+42} ${ky-10} ${ankle+15} ${h-39}`,null,side>0?edge:backlit,1.5);
    path(`M${knee-23} ${ky-7} Q${knee+6} ${ky-2} ${knee+22} ${ky-28}
    M${knee-21} ${ky+5} Q${knee-11} ${ky+19} ${ankle-14} ${h-37}`,null,light,1.3);
    c.save();c.translate(ankle,h);
    path("M-17 -42 L13 -44 L9 -17 L-11 -13Z","#141b24");
    path("M-15 -39L13 -32 M-15 -32L12 -26 M-12 -24L13 -32 M-12 -24L9 -20",null,backlit,1.2);
    path("M-9 -30 L10 -28 L11 -11 Q20 -9 31 -8 Q40 -11 41 -5 L38 -1 Q3 1 -14 -1 Q-17 -10 -10 -15Z",ink);
    path("M-9 -15L7 -22M-10 -24L9 -26M-8 -19L9 -28",null,"#676451",1.2);
    path("M-14 -3Q5 -1 28 -3Q40 -3 40 -6",null,edge,1.6);
    c.restore();
  }
  leg(-1,back,0);leg(1,front,step);
  c.save();c.translate(hipX,hipY);c.rotate(lean);
  function arm(far) {
    const sx=far?19:-18, sy=far?-134:-130;
    const chamber=lead ? 0 : (jade ? -5 : 7);
    const guard=ease((push-.12)/.62);
    const wx=far ? 49+24*lift+17*breadth-17*guard+11*draw :
      5+38*lift+14*breadth*lift-23*draw+94*push*breadth+9*push;
    const wy=far ? 10-164*lift+138*guard-9*draw+chamber :
      24-123*lift+13*draw-3*push+11*sin(push*PI)+chamber;
    const dx=wx-sx,dy=wy-sy,span=max(1,hypot(dx,dy));
    const offset=sqrt(max(0,94**2-(span/2)**2));
    const ex=(sx+wx)/2-(dy/span)*offset,ey=(sy+wy)/2+(dx/span)*offset;
    const a=Math.atan2(ey-sy,ex-sx), b=Math.atan2(wy-ey,wx-ex);
    const cuffX=wx-17*cos(b),cuffY=wy-17*sin(b);
    const fold=far?14:18+8*push;
    const sleeve=shade(c.createLinearGradient(sx,sy-22,ex,ey+51),
      [0,far?dark:light],[.24,far?ink:mid],[.76,dark],[1,"#090f19"]);
    const topX=ex+sin(a)*24,topY=ey-cos(a)*24;
    const cx=cuffX+sin(b)*22,cy=cuffY-cos(b)*22;
    const u=cuffX-sin(b)*27,v=cuffY+cos(b)*27+fold;
    // The sleeve hangs below the elbow even as the forearm raises.
    if (far) {
      c.save();c.translate(sx,sy);c.rotate(a);
      path("M-11 -17Q23 -35 91 -23Q122 3 82 33L-16 25Z",sleeve);
      path("M-11 -17Q23 -35 91 -23",null,edge,1.6);
      c.restore();
      c.save();c.translate(wx,wy);c.rotate(b);
      path("M-16 -22 Q-61 -25 -84 -30 Q-119 -26 -115 9Q-118 29 -76 25L-16 20Z","#101624");
      path("M-16 20 Q-78 31 -101 20 M-19 -22L-58 -25",null,edge,1.1);
      path("M-18 -22L-14 21L-25 22L-28 -22Z","#564230",edge,1.3);
      c.restore();
    } else {
      path(`M${sx-24} ${sy-9} Q${sx-7} ${sy-32} ${sx+23} ${sy-19}
        Q${topX-8} ${topY+3} ${topX} ${topY}
        Q${cx-13} ${cy-3} ${cx} ${cy}
        Q${wx} ${wy+6} ${u} ${v}
        L${u-9} ${v-2}
        Q${ex+4} ${ey+40+fold} ${ex-31} ${ey+33}
        Q${sx-37} ${sy+51} ${sx-24} ${sy-9}Z`,sleeve);
      path(`M${sx-23} ${sy-11} Q${sx-3} ${sy-35} ${sx+23} ${sy-19}
        Q${topX-6} ${topY+2} ${topX} ${topY}
        Q${cx-13} ${cy-3} ${cx} ${cy}`,null,rim,1.55);
      path(`M${cx} ${cy}Q${wx} ${wy+6} ${u} ${v}L${u-7} ${v-3}Q${wx-9} ${wy} ${cx-6} ${cy+2}`,"#5b4733",edge,1.1);
      path(`M${sx-20} ${sy+1} Q${ex-6} ${ey+30} ${ex+6} ${ey+9}
        Q${ex-16} ${ey+60} ${sx-20} ${sy+1}`,"#0d1522");
      path(`M${ex-20} ${ey+23} Q${u-2} ${v-22} ${cx-8} ${cy+4}
        Q${u-6} ${v-4} ${ex-20} ${ey+23}`,mid);
      path(`M${sx-19} ${sy-6} Q${ex-18} ${ey+3} ${ex} ${ey-6}`,null,"#58524b",1.1);
    }
    if(lead && !far) {
      path(`M${cx-21} ${cy-3} Q${wx-25} ${wy+3} ${u-18} ${v-4}
        M${cx-24} ${cy-4} Q${wx-28} ${wy+3} ${u-21} ${v-5}`,null,"#a48a5e",1.4);
      path(`M${ex-19} ${ey+11} Q${ex-18} ${ey+25} ${u-19} ${v-24}
        Q${ex-15} ${ey+41} ${ex-19} ${ey+11}`,"#435062");
      path(`M${sx-15} ${sy-11} Q${sx+4} ${sy-28} ${sx+21} ${sy-17}`,null,lit,2);
    }
    // Bracer and an open palm with separately silhouetted fingers.
    c.save();c.translate(wx,wy);c.rotate(b);
    path("M-21 -10L2 -7L3 7L-22 10Z","#2b2828");
    path("M-21 -10L2 -7M-6 -8L-8 7M-13 -8L-16 7",null,edge,1.35);
    const palm=1.71-lift*(far?2.94:2.47)+(far?1.85*guard:-.65*push);
    c.rotate(palm-b);
    if(!far && pose.fist>.66) {
      c.rotate(.5);
      path("M-5 -6L13 -11Q24 -13 26 -5L26 6Q24 10 13 10L-4 7Z","#192339",mid,1);
      path("M-3 -7L13 -11Q23 -13 25 -7 M20 -6L25 -5 M20 0L25 1 M20 5L25 6",null,lit,1.1);
    } else {
    path("M-6 -5 Q0 -9 6 -9L14 -10L27 -13Q32 -12 30 -10L18 -6L38 -7Q42 -6 40 -4L22 -2L42 -2Q46 -1 43 1L22 2L38 4Q42 6 38 7L20 6L10 9Q6 12 13 17Q13 21 7 18L-2 10L-6 5Z","#18191d");
    path("M-2 -6 Q7 -11 14 -10 L28 -13 M20 -6L38 -7 M20 -2L42 -2L44 0M10 10Q11 14 13 17",null,lit,1.35);
    }
    c.restore();
    const handX=wx+27*cos(palm), handY=wy+27*sin(palm);
    return [hipX+handX*cos(lean)-handY*sin(lean),hipY+handY*cos(lean)+handX*sin(lean)];
  }
  arm(true);
  // Sash tails, back panel, robe and lapels.
  const trail=lead ? -111-53*cloth+9*wind : -64-23*cloth+3*wind;
  const tail=lead ? trail+16*(1-space) : trail;
  c.save();
  if(!lead) c.scale(.73+.22*space,.86);
  path(`M-27 -15 Q-83 ${wind*5} ${tail-32} ${-3+wind*9} Q-91 ${23+wind*6} -21 0Z`,belt);
  path(`M-19 -14 Q-105 21 ${trail-9} ${55+wind*9} Q-97 46 -29 1Z`,shadow);
  path(`M-36 -37 Q-73 30 ${trail} ${62+wind*4} Q-93 96 -42 96 L-12 111 L18 65 L44 83 L65 66 L75 75 L106 63 Q50 28 32 -34Z`,ink);
  path(`M-44 -14Q-68 39 ${trail+10} 65 L-92 71 Q-58 55 -44 -14 M-27 -25L-71 81 L-44 89 L-14 12 M11 -7Q9 51 -9 91 Q20 60 19 2 M25 -17L69 61 L93 62 Q53 30 25 -17`,mid);
  path(`M${trail} ${62+wind*4} Q-91 96 -42 96 L-12 111 M75 75 L106 63 L74 42`,null,backlit,1.8);
  path(`M${trail+7} ${60+wind*4}Q-109 81 -47 86 L-12 102 L12 64`,null,edge,1.8);
  path(`M-28 -25 Q-45 20 ${trail+12} 58 Q-81 44 -49 60 Q-20 16 -28 -25Z`,dark);
  path(`M0 -1 Q-2 50 -30 81 Q8 52 13 -16Z`,light);
  path("M27 -27Q62 33 94 60L79 60L53 42L76 64Q38 49 24 -4Z",dark);
  if(lead) {
    path(`M-33 -23 Q-77 25 ${tail-30} ${-2+wind*9}
      Q-89 ${27+wind*6} -24 -1Z`,belt);
    path(`M-34 -22 Q-80 21 ${tail-30} ${-2+wind*9}`,null,flare,1.9);
  }
  c.restore();
  path("M-18 -161 Q-63 -144 -50 -98 L-42 -62 L-50 -40 L-39 -29 Q-50 -13 -45 -9 L33 -20 L43 -33 L37 -43 Q56 -103 32 -143 L13 -161Z",dark);
  path("M-27 -151Q-65 -137 -46 -91 L-40 -69 Q-36 -119 -27 -151 M-39 -23L28 -50 Q6 -47 -45 -38 M-35 -70Q-3 -54 25 -52 Q-5 -65 -35 -70",mid);
  path("M10 -160Q27 -126 31 -85Q42 -119 26 -153Z","#a38357");
  path("M-20 -164 Q23 -132 38 -82 L22 -103 Q-18 -143 -33 -148Z","#826243");
  path("M-31 -149 Q9 -125 36 -84 M11 -159 Q26 -139 31 -101 M32 -143 Q53 -109 38 -46",null,rim,1.8);
  path("M-47 -34 Q11 -26 39 -42 L42 -19 Q13 -3 -45 -12Z",belt);
  path("M-45 -31 Q7 -21 39 -39 M-45 -13 Q11 -3 42 -20",null,flare,1.7);
  path("M-29 -35L-15 -30L-19 -11L-36 -14Z",shadow);
  if (lead) {
    path("M-33 -31Q-7 -21 39 -35L40 -30Q-6 -13 -33 -27Z",flare);
    path("M-40 -26L-23 -36L-14 -18L-28 -9Z","#9a572c",edge);
    disc(c,-26,-23,5,lit);
    path("M-29 -10 L-36 23 L-32 28 L-29 20 L-27 -10",belt);
  }
  // An opaque wrapped head and a continuous veil. All contour detail
  // belongs to the cloth, even when the figure turns or inclines.
  c.save();
  c.translate(1,-184);
  c.rotate(-lean*.68+.035*draw-.04*push+.08*ease((t-12.75)/1.1));
  const hood=shade(c.createLinearGradient(-35,-16,27,10),
    [0,light],[.18,mid],[.63,dark],[1,"#060b14"]);
  path("M-27 -15Q-26 -38 -6 -41Q18 -45 26 -19L28 0L26 17L14 44L-13 31L-35 30Z",hood);
  path("M-32 -9Q-27 -39 -6 -41Q23 -44 27 -14L29 3Q28 16 19 25L3 32L-15 17Z","#090e15");
  path("M2 -28Q-10 -1 -17 7L-5 25L-27 12L-36 36L-36 -1Q-36 -37 -4 -41Z",hood);
  path("M26 -15Q31 4 25 16L13 35",null,lit,1.85);
  path("M-18 -10Q-4 1 28 -6L26 14Q9 23 -13 16Z","#101621");
  path("M-9 4Q4 10 27 2Q11 12 -11 11Z","#262c33");
  path("M-26 -2Q-18 19 24 14L34 37L20 48Q-15 41 -43 20Z",mid);
  path("M-35 9Q-3 34 24 19L16 37Q-18 32 -35 9",dark);
  path("M-40 16Q-5 39 27 33 M-37 9Q-9 30 9 26",null,light,1.7);
  path("M26 18L33 36L31 39",null,rim,1.8);
  if(lead) {
    // Woven reed brim and a low lacquered crown. Back tie lags behind.
    path(`M-31 -8Q-72 ${-20+wind*3} -95 ${22+wind*11}Q-59 4 -30 -4Z`,shadow);
    path(`M-31 -8Q-71 ${-11+wind*3} -119 ${5+wind*10}Q-68 6 -30 -2Z`,belt);
    path("M-55 -16Q-50 -52 -8 -56Q24 -52 64 -18Q8 -2 -55 -16Z",ink);
    disc(c,1,-15,68,"#0a1019",8);
    const straw=shade(c.createLinearGradient(-54,-40,63,-19),
      [0,"#795236"],[.14,"#49311f"],[.38,"#886239"],[.64,"#453423"],[1,"#bc8b50"]);
    path("M-71 -13Q-41 -30 -10 -53Q-4 -57 2 -51Q40 -28 71 -15Q17 -29 -71 -13Z",straw);
    for(let i=-6;i<=6;i++){
      const x=i*10;
      path(`M-6 -51Q${x*.45-5} -34 ${x} ${-22+x*x*.00144}`,null,i%2?"#251a15ab":"#f6c47575",1.2);
    }
    path("M-69 -14 Q-8 -30 70 -15L66 -11 Q-2 -23 -67 -9Z","#37251b");
    path("M-71 -13Q-43 -30 -10 -53Q-4 -57 2 -51Q40 -28 71 -15",null,lit,1.6);
    path("M-69 -11Q-8 -26 69 -13",null,"#e0b071",1.6);
    path("M-21 -45L-6 -55L12 -46L9 -45L-6 -52L-17 -43Z",ink);
    path("M-28 -16Q-18 25 0 32",null,"#987955",1.1);
  } else {
    path("M-36 -6Q-29 -32 -8 -31L26 -22L27 -11Q7 -25 -26 -8Z",jade?"#627b71":"#a07b63");
    path("M-34 -12Q-16 -46 1 -40Q21 -36 27 -18",null,edge,1.7);
    path("M-35 -8Q-51 7 -46 43L-30 11Z",dark);
  }
  c.restore();
  const tip=arm(false);
  c.restore();
  return tip;
}

export function drawSchool(c,w,t) {
  // All dimensions are in stage units. The two adult novices practice a
  // fraction of a second later, and face each other from opposite sides.
  const space=ease((w-640)/945);
  const scale=min(1.22,w*.00107);
  const center=w*lerp(.318,.35,ease((w-645)/520));
  function place(role,x,y,s) {
    c.save();
    c.translate(x,y);
    c.scale(role===2?-s:s,s);
    const [px,py]=form(c,t,role,space);
    c.restore();
    return [x+px*s,y+py*s];
  }
  place(1,w*lerp(.073,.105,space),757,.52*scale);
  place(2,w*lerp(.932,.905,space),753,.55*scale);
  return place(0,center,783,scale);
}
