// A fictional hilltop school. Geometry and motion are generated here, without
// image assets or a network request. Coordinates use a 1000-unit stage height.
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
function haze(c,x,y,r,h,color) {
  c.save();c.translate(x,y);c.scale(r,h);
  const g=shade(c.createRadialGradient(0,0,0,0,0,1),[0,color],[1,color.slice(0,7)+"00"]);
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}

// Build the painted background once. Use a repeatable seed even on resize.
function landscape(c,w) {
  let seed=72514;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const path=brush(c),moonX=w*.306,moonY=341,moonR=min(201,w*.27);
  c.lineJoin=c.lineCap="round";
  function wash(...stops) {
    c.fillStyle=shade(c.createLinearGradient(0,0,0,1000),...stops);
    c.fillRect(0,0,w,1000);
  }
  wash([0,"#0a1525"],[.24,"#344456"],[.52,"#a89a82"],[.72,"#7a7772"],[1,"#1a2632"]);
  haze(c,moonX,moonY,moonR*3.6,moonR*2.5,"#ffbc60b9");
  haze(c,moonX,moonY,moonR*1.65,moonR*1.65,"#ffdc84e0");
  for(let i=0;i<260;i++)disc(c,rand()*w,rand()*380,.3+rand()**4*1.4,"#ffecd578");
  // Moon, soft pools of ink and edge light.
  c.save();
  const moon=shade(c.createLinearGradient(0,moonY-moonR,0,moonY+moonR),
    [0,"#fff3c4"],[.51,"#ffdc8f"],[1,"#da9052"]);
  disc(c,moonX,moonY,moonR,moon);
  c.clip();
  for(let i=0;i<285;i++){
    const r=2+rand()**4*61;
    haze(c,moonX+moonR*(rand()*2-1),moonY+moonR*(rand()*2-1),r,r,i%2?"#b5661e15":"#fffce22c");
  }
  c.restore();
  c.strokeStyle="#fff6d9ae";c.lineWidth=1.6;c.stroke();
  for(let i=0;i<32;i++){
    const x=rand()*w, y=155+rand()*294;
    haze(c,x,y,72+rand()*354,3+rand()*16,i%3?"#ffcf9120":"#8566562a");
  }
  function pine(x,y,s,color) {
    c.save();c.translate(x,y);c.scale(s,s);
    path("M-1 3L1 -32L2 3Z",color);
    for(let i=0;i<7;i++){
      const dir=i%2?1:-1, cy=-32+3.8*i;
      const cx=dir*(i+1)*1.2;
      path(`M0 ${cy} l${cx} 4 l${cx*.8} -2 l${cx*.5} 3 l${-cx*2.3} 1Z`,color);
    }
    c.restore();
  }
  function tower(x,y,s) {
    c.save();c.translate(x,y);c.scale(s,s);
    const color="#313642";
    for(let k=0;k<4;k++) {
      c.save();c.translate(0,-k*28);c.scale(1-k*.092,1);
      path("M-40 0V-28H41V0ZM-54 0V-27H-51V0ZM51 0V-27H54V0Z",color);
      for(let i=-4;i<5;i++)if(rand()>.36){
        c.fillStyle=rand()>.4?"#f8bf6e":"#ad865c"; c.fillRect(7*i,-15,3,6);
      }
      path("M-71 -36 Q-51 -18 -8 -44 L0 -53 L8 -44 Q49 -19 71 -36 Q64 -25 55 -22 Q0 -17 -55 -22 Q-66 -26 -71 -36",color);
      path("M-71 -36 Q-51 -18 -8 -44 L0 -53",null,"#bc956a",1.7);
      c.restore();
    }
    path("M-3 -125L0 -162L3 -125Z",color);
    disc(c,0,-141,3,color);
    c.restore();
  }
  // Faceted ridges, atmospheric perspective and slivers of light on rock.
  function ridge(nodes, top,base,jag,trees=0,temple=false) {
    const points=[];
    function split(x,y,a,b,noise){
      if(a-x<4){points.push([x,y]);return;}
      const u=.38+rand()*.24;
      const j=lerp(y,b,u)+(rand()-.5)*noise;
      split(x,y,lerp(x,a,u),j,noise*.62);
      split(lerp(x,a,u),j,a,b,noise*.62);
    }
    for(let i=1;i<nodes.length;i++){
      const [a,b]=nodes[i-1], [x,y]=nodes[i];
      split(a*w,b,x*w,y,jag);
    }
    points.push([w,nodes.at(-1)[1]]);
    const highest=min(...points.map(p=>p[1]));
    const grad=shade(c.createLinearGradient(0,highest,0,790),[0,top],[1,base]);
    const silhouette="M"+points.join("L")+`L${w} 850L0 850Z`;
    path(silhouette,grad);
    c.save();c.clip(new Path2D(silhouette));
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[x,y]=points[i];
      const dx=(rand()*75-12)*(x<w*.35?-1:1);
      path(`M${a} ${b-4}L${x} ${y}l${-dx} ${rand()*173+19}Z`,
        b>y?"#ffe7ac0c":"#15213110");
    }
    c.restore();
    if(trees)for(const [x,y] of points) {
      if(temple && Math.abs(x-w*.824)<39)continue;
      if(rand()<.23)pine(x,y+2,trees*(.12+.88*rand()**3),top);
    }
  }
  ridge([[0,210],[.14,362],[.3,510],[.41,470],[.57,315],[.592,349],[.625,316],[.68,250],[.71,301],[.755,294],[.82,405],[1,320]],"#666572","#b3a28a",73);
  haze(c,moonX,500,810,122,"#ffdd9fba");
  ridge([[0,262],[.15,445],[.21,422],[.32,558],[.55,495],[.62,426],[.67,440],[.76,375],[.84,326],[.93,252],[1,260]],"#444f60","#988a7c",83,.32);
  for(let i=0;i<42;i++)haze(c,rand()*w,414+rand()*177,100+rand()*300,11+rand()*53,"#e5cca229");
  tower(w*.824,354,min(1,w/1250));
  ridge([[0,196],[.08,365],[.17,493],[.32,622],[.42,610],[.565,559],[.7,529],[.76,423],[.795,350],[.852,346],[.92,399],[1,326]],"#2d3a4c","#717478",52,.74,true);
  haze(c,w*.77,404,480,95,"#b0bbbc40");
  haze(c,w*.74,377,380,24,"#bfc1b732");
  haze(c,w*.81,396,174,8,"#d2cebf33");
  for(let i=0;i<35;i++)haze(c,rand()*w,516+rand()*150,70+rand()*300,8+rand()*33,"#f0e2c125");
  haze(c,moonX,587,min(w*.45,540),211,"#ffd490ba");
  ridge([[0,324],[.07,445],[.15,586],[.28,704],[.485,720],[.57,675],[.615,641],[.719,632],[.866,527],[.95,403],[1,337]],"#172434","#495663",52,1.2);
  haze(c,moonX,695,480,105,"#ffc67c88");
  haze(c,moonX,531,392,127,"#ffe29a49");
  haze(c,w*.47,555,306,21,"#ffe2a448");
  haze(c,w*.39,540,189,7,"#ffe2a433");
  haze(c,w*.64,625,451,102,"#0a131d60");
  // Distant light glances across a wet stone terrace.
  const floor=shade(c.createLinearGradient(0,754,0,1000),[0,"#252934"],[.17,"#101825"],[.52,"#0b111b"],[1,"#070b12"]);
  c.fillStyle=floor;c.fillRect(0,751,w,251);
  haze(c,moonX,755,min(450,w*.44),41,"#ffcb77b0");
  for(let i=0;i<w*1.15;i++){
    const t=rand()**3,x=rand()*w,y=752+t*210;
    c.globalAlpha=(1-t)*(.02+rand()*.49)*(.15+.85*bell((x-moonX)/224));
    c.fillStyle=rand()>.34?"#ffce81":"#080e15";
    c.fillRect(x,y,1+rand()*(23+75*t),.5+rand()*1.8);
  }
  c.globalAlpha=1;
  for(let y of [753,760,779,824,923]){
    c.fillStyle="#0a1019bb";c.fillRect(0,y,w,(y-750)*.025+.9);
    for(let i=-6;i<=7;i++) {
      const x=w*.45+i*(117+1.7*(y-750));
      path(`M${x} ${y}l${i*(y-740)*1.4} ${(y-740)*1.4}`,null,"#05081282",1.1);
    }
  }
  // Ink boughs. Small sprays of needles frame both sides.
  function bough(x,y,len,a,r,steps) {
    const end=x+len*cos(a),h=y+len*sin(a);
    const mx=(x+end)/2,my=(y+h)/2+(rand()-.5)*len*.37;
    const dx=-sin(a)*r,dy=cos(a)*r;
    path(`M${x+dx} ${y+dy}Q${mx+dx} ${my+dy} ${end+dx*.44} ${h+dy*.44}L${end-dx*.44} ${h-dy*.44}Q${mx-dx} ${my-dy} ${x-dx} ${y-dy}`,ink);
    if(steps>0) {
      bough(end,h,len*(.58+rand()*.3),a+(rand()-.5)*.91,r*.66,steps-1);
      bough(end,h,len*(.38+rand()*.4),a+(.45+rand()*.75)*(rand()<.5?1:-1),r*.43,steps-1);
    } else {
      c.beginPath();
      for(let i=0;i<46;i++){
        const v=rand()*3.6-.28,n=rand()*25+5,xx=end+(rand()-.5)*10;
        c.moveTo(xx,h);c.lineTo(xx+cos(v)*n*1.44,h-sin(v)*n*.64);
      }
      c.lineWidth=1.55;c.strokeStyle=ink;c.stroke();
    }
  }
  c.save();c.scale(min(1,w/1420),min(1,w/1420));
  bough(-31,179,121,-.65,22,6);bough(-51,202,107,-.13,13,5);
  bough(-28,71,177,-.3,18,6);
  c.restore();
  c.save();c.translate(w,0);c.scale(-min(1,w/1510),min(1,w/1510));
  bough(-18,89,150,-.46,22,6);bough(-40,197,95,-.53,14,5);
  c.restore();
  // Fixed paper tooth. No random shimmering between frames.
  const tooth=c.canvas.ownerDocument.createElement("canvas");
  tooth.width=tooth.height=233;
  const grain=tooth.getContext("2d");
  for(let i=0;i<1110;i++){
    grain.fillStyle=i%2?"#0407130a":"#ffdfa111";
    grain.fillRect(rand()*233,rand()*233,rand()*2+.65,rand()*1.5+.55);
  }
  c.fillStyle=c.createPattern(tooth,"repeat");
  c.fillRect(0,0,w,930);
  wash([0,"#04091047"],[.18,"#00000000"],[.74,"#00000000"],[1,"#060a11b8"]);
}

// A short form in two passes. Set the palm by reach, solve the two-bone
// elbow in local space. Weight transfers across two grounded feet before
// the hand arrives, and the free hems follow with a phase delay.
function form(c,t) {
  const path=brush(c);
  const press=(time,at,span)=>ease((time-at+span)/span)*(1-ease((time-at-.35)/1.17));
  const reach=u=>.69*press(u,5.2,.9)+press(u,9.5,.54);
  const push=reach(t),weight=reach(t+.18),cloth=reach(t-.13),
        draw=bell((t-4.25)/.55)+bell((t-8.86)/.54),
        settle=ease((t-1)/2.8)*(1-ease((t-11.6)/2.3)),
        lift=ease((t-1.4)/2.3)*(1-ease((t-11.15)/2.4)),
        breath=sin(t*1.75),wind=sin(t*2.7)+.4*sin(t*4.65),
        lean=.025+.17*weight-.052*draw,
        shift=weight*47-draw*13,
        open=101,
        hipY=-197+settle*26+weight*23+breath*1.6,
        hipX=shift-8-29*(1-settle), front=open+8-98*(1-settle), back=-open,
        step=sin(PI*settle)*13;
  const edge="#b88b58",lit="#ffe4a3",mid="#222b39",backlit="#6f6150";
  disc(c,0,0,open*1.36,"#050c16ab",6);
  // Loose trousers, lower legs and slippers in fixed contact with the stone.
  function leg(side,foot,high) {
    const x=hipX+side*21,y=hipY-1,h=-high;
    const knee=side<0 ? lerp(foot,x,.49)+6 : foot+18-31*settle+34*weight;
    const ky=lerp(y,h,.44)-16*weight;
    const ankle=foot-5;
    const fabric=shade(c.createLinearGradient(knee-41,0,knee+28,0),
      [0,"#080f19"],[.5,"#171e2a"],[1,"#0b121d"]);
    path(`M${x-32} ${y-12} Q${knee-44} ${ky-23} ${knee-30} ${ky+15}
      L${ankle-18} ${h-45} l5 9 -1 7 6 3 -1 17 23 0 -3 -18 7 -8 -1 -5
      Q${knee+33} ${ky+16} ${knee+29} ${ky-5} Q${knee+22} ${ky-32} ${x+22} ${y-21}Z`,fabric);
    if(side<0) {
      path(`M${ankle-16} ${h-42} Q${knee-42} ${ky-43} ${x} ${y-8}
        L${x+20} ${y} Q${knee+34} ${ky+21} ${ankle+15} ${h-27}Z`,fabric);
    }
    path(`M${knee-2} ${ky}Q${ankle} ${h-27} ${ankle-16} ${h-49} Q${knee-2} ${ky+24} ${knee-2} ${ky}`,mid);
    path(`M${knee+17} ${ky-21} Q${knee+42} ${ky-10} ${ankle+15} ${h-39}`,null,side>0?edge:backlit,1.5);
    c.save();c.translate(ankle,h);
    path("M-9 -30 L10 -28 L11 -11 Q20 -9 31 -8 Q40 -11 41 -5 L38 -1 Q3 1 -14 -1 Q-17 -10 -10 -15Z",ink);
    path("M-9 -15L7 -22M-10 -24L9 -26M-8 -19L9 -28",null,"#676451",1.2);
    path("M-14 -3Q5 -1 28 -3Q40 -3 40 -6",null,edge,1.6);
    c.restore();
  }
  leg(-1,back,0);leg(1,front,step);
  c.save();c.translate(hipX,hipY);c.rotate(lean);
  function arm(far) {
    const sx=far?19:-18, sy=far?-134:-130;
    const wx=far?65+15*lift-push+12*draw:12+45*lift-30*draw+108*push;
    const wy=far?10-164*lift+97*push-13*draw:24-115*lift+21*draw-36*push;
    const dx=wx-sx,dy=wy-sy,span=max(1,hypot(dx,dy));
    const offset=sqrt(max(0,94**2-(span/2)**2));
    const ex=(sx+wx)/2-(dy/span)*offset,ey=(sy+wy)/2+(dx/span)*offset;
    const a=Math.atan2(ey-sy,ex-sx), b=Math.atan2(wy-ey,wx-ex);
    const cuffX=wx-17*cos(b),cuffY=wy-17*sin(b);
    const fold=far?14:18+8*push;
    const sleeve=shade(c.createLinearGradient(sx,sy-22,ex,ey+51),
      [0,far?"#181f2b":"#363a41"],[.38,far?"#0b121e":"#192333"],[1,"#090f19"]);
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
        Q${cx-13} ${cy-3} ${cx} ${cy}`,null,far?edge:rim,1.55);
      path(`M${cx} ${cy}Q${wx} ${wy+6} ${u} ${v}L${u-7} ${v-3}Q${wx-9} ${wy} ${cx-6} ${cy+2}`,"#5b4733",edge,1.1);
      path(`M${sx-20} ${sy+1} Q${ex-6} ${ey+30} ${ex+6} ${ey+9}
        Q${ex-16} ${ey+60} ${sx-20} ${sy+1}`,"#0d1522");
      path(`M${ex-20} ${ey+23} Q${u-2} ${v-22} ${cx-8} ${cy+4}
        Q${u-6} ${v-4} ${ex-20} ${ey+23}`,mid);
      path(`M${sx-19} ${sy-6} Q${ex-18} ${ey+3} ${ex} ${ey-6}`,null,"#58524b",1.1);
    }
    // Bracer and an open palm with separately silhouetted fingers.
    c.save();c.translate(wx,wy);c.rotate(b);
    path("M-21 -10L2 -7L3 7L-22 10Z","#2b2828");
    path("M-21 -10L2 -7M-6 -8L-8 7M-13 -8L-16 7",null,edge,1.35);
    c.rotate(1.71-b-lift*(far?2.94:2.47)-push*(far?-1.48:.65));
    path("M-6 -5 Q0 -9 6 -9L14 -10L27 -13Q32 -12 30 -10L18 -6L38 -7Q42 -6 40 -4L22 -2L42 -2Q46 -1 43 1L22 2L38 4Q42 6 38 7L20 6L10 9Q6 12 13 17Q13 21 7 18L-2 10L-6 5Z","#18191d");
    path("M-2 -6 Q7 -11 14 -10 L28 -13 M20 -6L38 -7 M20 -2L42 -2L44 0M10 10Q11 14 13 17",null,lit,1.35);
    c.restore();
    const handX=wx+27*cos(1.71-lift*2.47-push*.65), handY=wy+27*sin(1.71-lift*2.47-push*.65);
    return [hipX+handX*cos(lean)-handY*sin(lean),hipY+handY*cos(lean)+handX*sin(lean)];
  }
  arm(true);
  // Sash tails, back panel, robe and lapels.
  const trail=-118-59*cloth+8*wind;
  path(`M-27 -15 Q-83 ${wind*5} ${trail-32} ${-3+wind*9} Q-91 ${23+wind*6} -21 0Z`,"#863e29");
  path(`M-19 -14 Q-105 21 ${trail-9} ${55+wind*9} Q-97 46 -29 1Z`,"#66362a");
  path(`M-36 -37 Q-73 30 ${trail} ${62+wind*4} Q-93 96 -42 96 L-12 111 L18 65 L44 83 L65 66 L75 75 L106 63 Q50 28 32 -34Z`,ink);
  path(`M-44 -14Q-68 39 ${trail+10} 65 L-92 71 Q-58 55 -44 -14 M-27 -25L-71 81 L-44 89 L-14 12 M11 -7Q9 51 -9 91 Q20 60 19 2 M25 -17L69 61 L93 62 Q53 30 25 -17`,mid);
  path(`M${trail} ${62+wind*4} Q-91 96 -42 96 L-12 111 M75 75 L106 63 L74 42`,null,backlit,1.8);
  path("M-18 -161 Q-63 -144 -50 -98 L-42 -62 L-50 -40 L-39 -29 Q-50 -13 -45 -9 L33 -20 L43 -33 L37 -43 Q56 -103 32 -143 L13 -161Z","#141e2c");
  path("M-27 -151Q-65 -137 -46 -91 L-40 -69 Q-36 -119 -27 -151 M-39 -23L28 -50 Q6 -47 -45 -38 M-35 -70Q-3 -54 25 -52 Q-5 -65 -35 -70",mid);
  path("M10 -160Q27 -126 31 -85Q42 -119 26 -153Z","#a38357");
  path("M-20 -164 Q23 -132 38 -82 L22 -103 Q-18 -143 -33 -148Z","#826243");
  path("M-31 -149 Q9 -125 36 -84 M11 -159 Q26 -139 31 -101 M32 -143 Q53 -109 38 -46",null,rim,1.8);
  path("M-47 -34 Q11 -26 39 -42 L42 -19 Q13 -3 -45 -12Z","#6d3122");
  path("M-45 -31 Q7 -21 39 -39 M-45 -13 Q11 -3 42 -20",null,"#d28c49",1.7);
  path("M-29 -35L-15 -30L-19 -11L-36 -14Z","#9b693d");
  // Profile, pinned hair and wind-blown tie.
  c.save();c.translate(1,-181);c.rotate(-lean*.74+.035*draw-.035*push);
  path("M-18 4 L-18 27 L13 38 L10 20 L22 20 Q26 18 24 11 L26 8 L24 6 L27 4 L26 1 L31 -1 L24 -10 L25 -14 L22 -28 Q12 -45 -12 -35 Q-38 -24 -18 4Z","#191c22");
  path("M9 21 L-1 12 L-12 27 L8 34Z","#0c111b");
  path("M19 -29 Q24 -26 25 -14 L24 -10 L31 -1 L26 1 L27 4 L24 6 L26 8 L24 11 Q26 18 22 20 L11 20 L13 34",null,lit,1.3);
  path("M24 -14 L12 -11 L21 -10 M25 -7L18 -6 L23 -4","#967452");
  path("M-16 -32 Q-34 -56 -46 -36 Q-56 -17 -27 -18 L-26 -6Q-29 -26 -16 -32Z",ink);
  path("M-23 -22Q-25 -44 -45 -36 M-37 -19L-23 -36",null,edge,1.8);
  path(`M-29 -28Q-63 ${-31+wind*8} -112 ${-13-wind*9}Q-77 ${-20+wind*6} -67 -16Q-52 -21 -27 -23Z`,"#67331f");
  path(`M-30 -28Q-88 ${-4-wind*9} -99 ${16+wind*7}`,null,"#281d1e",3);
  path("M23 -27 Q15 -35 6 -20 L0 -10 L-7 -9 L-15 9 L-18 17 Q-29 0 -28 -12 Q-28 -37 -5 -41 Q12 -43 23 -27Z",ink);
  path("M-25 -22 Q-6 -50 21 -30 M-22 -17 Q-2 -39 14 -32",null,"#74614b",1.5);
  path("M-6 -7 Q-13 -14 -13 -3 Q-11 6 -7 4",null,backlit,1.4);
  path("M15 -30Q31 -27 30 -12 Q27 -23 15 -24",ink);
  c.restore();
  const tip=arm(false);
  c.restore();
  return tip;
}

function gust(c,x,y,wick,t,strong) {
  const u=strong?(t-9.29)/1.02:(t-4.95)/1.22;
  if(u<=0 || u>=1 || wick<=x)return;
  const start=ease((u-.23)/.77),end=ease(min(1,u/.52));
  const envelope=sin(PI*u)**1.2;
  c.save();
  c.globalCompositeOperation="lighter";
  for(let k=0;k<5;k++){
    const point = p => [
      lerp(x,wick,p),
      lerp(y,577,p)+sin(PI*p)*(22*sin(p*4.5-u*6+k*.55)-9+9*k) + (k-2)*3
    ];
    const [a,b]=point(start);
    c.beginPath();c.moveTo(a,b);
    for(let j=1;j<=32;j++)c.lineTo(...point(lerp(start,end,j/32)));
    const gl=shade(c.createLinearGradient(a,0,lerp(x,wick,end),0),
      [0,"#e8d6ba00"],[.4,"#fae5bc"],[.8,"#ffecd7aa"],[1,"#fff0ac00"]);
    c.lineWidth=k===1?2.7:1.25;
    c.strokeStyle=gl;c.globalAlpha=(strong ? .41 : .28)*envelope;c.stroke();
    c.globalAlpha=.6*envelope;
    for(let j=0;j<10;j++){
      const progress=u*1.8-k*.022-j*.043;
      if(progress<0||progress>1)continue;
      const [px,py]=point(progress);
      disc(c,px,py+sin(k*2+j*47)*11,j%3 ? .8 : 1.5,"#ffdc98");
    }
  }
  c.restore();
}

export function createLegend(canvas) {
  const c=canvas.getContext("2d");
  const painting=canvas.ownerDocument.createElement("canvas");
  let width=0,height=0;
  return function draw(seconds,reduced=false){
    if(!canvas.width || !canvas.height)return;
    const t=reduced?5.2:Math.max(0,Math.min(15,Number.isFinite(seconds)?seconds:0));
    const w=1000*canvas.width/canvas.height;
    if(width!==canvas.width || height!==canvas.height) {
      width=canvas.width;height=canvas.height;
      const ratio=min(1,1920/width,1440/height);
      painting.width=Math.max(1,Math.round(width*ratio));painting.height=Math.max(1,Math.round(height*ratio));
      const b=painting.getContext("2d");
      b.scale(painting.width/w,painting.height/1000);
      landscape(b,w);
    }
    c.save();
    c.setTransform(1,0,0,1,0,0);
    const drift=reduced?0:ease(t/15)*.024;
    c.drawImage(painting,-width*.35*drift,-height*.75*drift,
      width*(1+drift),height*(1+drift));
    c.scale(height/1000,height/1000);
    c.lineJoin=c.lineCap="round";
    for(let i=0;i<6;i++){
      const v=t*.135+.85*i;
      haze(c,w*(.14*i+.13*sin(v)),525+132*sin(v*.35+16*i),310,34,"#c0d6e511");
    }
    // The silhouette stays readable in portrait without crossing the flame.
    const size=min(1.13,w*.00134);
    const x=w*lerp(.26,.30,ease((w-660)/320));
    c.save();c.translate(x,781);c.scale(size,size);
    const [tx,ty]=form(c,t);
    c.restore();
    if(!reduced) {
      gust(c,x+tx*size,781+ty*size,w*.7,t,false);
      gust(c,x+tx*size,781+ty*size,w*.7,t,true);
    }
    // Wind lifts the dust near the hand. No incremental state, so scrubbing
    // backward or jumping to a cue produces exactly the same frame.
    const air=33*ease((t-5.08)*1.6)+68*ease((t-9.34)*1.75);
    for(let i=0;i<88;i++) {
      const p=sin(i*56.23)**2;
      const a=(i*.61803399%1)*w;
      const x=a+sin(.51*i+t*.39)*18-t*(2+p*5)+air*bell((a-w*.5)/250);
      const y=787-((i*47+t*(1.8+p*11))%702)+8*cos(i+t*.62);
      const r=.45+p**4*1.55;
      c.globalAlpha=.48*(.5+.5*cos(i*19+t*1.9));
      disc(c,x,y,r,"#ffdc91");
      if(r>1.68)disc(c,x,y,r*2.7,"#ffc05540");
    }
    c.restore();
  };
}
