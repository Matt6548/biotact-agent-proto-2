import {drawSchool} from "./forms.js";
// A fictional hilltop school. Geometry and motion are generated here, without
// image assets or a network request. Coordinates use a 1000-unit stage height.
const {PI, sin, cos, max, min, sqrt, exp} = Math;
const tau = 2 * PI;
const lerp = (a,b,u) => a+(b-a)*u;
const ease = x => (x=min(1,max(0,x)), x*x*(3-2*x));
const bell = x => exp(-x*x);
const ink = "#090f18";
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

// The paper lanterns and silk threads move at different rates. Keep them
// beyond the students' silhouettes, even in a portrait frame.
function lantern(c,w,t,right) {
  c.save();
  const unit=min(1,w/1310), path=brush(c);
  c.translate(right?w:0,0); c.scale(right?-unit:unit,unit);
  path("M0 0H295Q158 18 96 52L0 167Z","#070d16");
  path("M0 144Q111 27 272 2M0 121Q81 42 166 21",null,"#846141",2);
  path("M6 82V23H95L63 43H31V60Z","#624539");
  c.translate(121,23);
  c.rotate(.047*sin(1.66*t+(right?1.3:0))+.022*sin(.86*t));
  const low=right?201:223;
  path("M0 0V"+low,null,"#291f1e",3);
  c.translate(0,low);
  haze(c,0,0,147,154,"#f98d3b82");
  const body=shade(c.createRadialGradient(-5,1,3,0,0,51),[0,"#fff9bd"],[.52,"#ffb74e"],[.8,"#ca4821"],[1,"#652417"]);
  disc(c,0,0,38,body,51);
  for(let y=-39;y<=40;y+=8){
    const r=38*sqrt(1-(y/51)**2);
    path("M"+(-r)+" "+y+"q"+r+" 5 "+r*2+" 0",null,"#56160973",1.35);
  }
  for(const y of [-48,47]){
    c.fillStyle="#221819"; c.fillRect(-20,y-5,40,10);
    c.fillStyle="#d3944e"; c.fillRect(-19,y-2,38,1.7);
  }
  c.translate(0,51);c.rotate(.12*sin(1.74*t+.65));
  path("M0 0V19",null,"#b38555",2.5);
  disc(c,0,15,5,"#f7b552");
  path("M-3 20L-6 59L-2 51L-2 60L5 58L3 20Z","#a4331a");
  path("M0 22L1 56",null,"#f57938",1.5);
  c.restore();
}

function reflection(c,w,t,strength){
  c.save();
  c.globalAlpha=min(1,max(0,strength));
  c.translate(w*.7,780);
  haze(c,0,0,228,47,"#ffb04d77");
  for(let i=0;i<50;i++){
    const y=i*1.23, shimmer=sin(.8*t+i*5);
    c.fillStyle=i%3?"#ffc87a48":"#ffc06520";
    c.fillRect(54*sin(i*2.3)-15+shimmer*2,y,16+11*shimmer,1.15);
  }
  c.restore();
}

function gust(c,x,y,wick,wickY,t,strong) {
  const u=strong?(t-9.315)/.255:(t-4.735)/.466;
  if(u<=0 || u>=1 || wick<=x)return;
  const start=ease((u-.18)/.82),end=ease(min(1,u/.51));
  const envelope=sin(PI*u)**1.2;
  c.save();
  c.globalCompositeOperation="lighter";
  for(let k=0;k<4;k++){
    const point = p => [
      lerp(x,wick,p),
      lerp(y,wickY,p)+sin(PI*p)*(22*sin(p*4.5-u*6+k*.55)-9+9*k) + (k-2)*3
    ];
    const [a,b]=point(start);
    c.beginPath();c.moveTo(a,b);
    for(let j=1;j<=32;j++)c.lineTo(...point(lerp(start,end,j/32)));
    const gl=shade(c.createLinearGradient(a,0,lerp(x,wick,end),0),
      [0,"#e8d6ba00"],[.4,"#fae5bc"],[.8,"#ffecd7aa"],[1,"#fff0ac00"]);
    c.lineWidth=k===1?2.7:1.25;
    c.strokeStyle=gl;c.globalAlpha=(strong ? .49 : .21)*envelope;c.stroke();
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
  return function draw(seconds,reduced=false,strength=1,court=null,angle=0,still=false){
    if(!canvas.width || !canvas.height)return;
    const t=Math.max(0,Math.min(15,Number.isFinite(seconds)?seconds:0));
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
    let anchor=court?.draw(t,width,height,strength,angle,reduced||still);
    const close=anchor && anchor.shot!=="wide";
    const drift=reduced?0:ease(t/15)*.024+(close ? .24 : 0);
    if(close) c.filter="blur("+Math.max(2,height*.005)+"px)";
    c.drawImage(painting,-width*.35*drift,-height*.75*drift,
      width*(1+drift),height*(1+drift));
    c.filter="none";
    // Backlight the last wisps, keeping the moon below the exposure of the wick.
    if(anchor?.shot==="ember"){
      c.fillStyle="#09152869";
      c.fillRect(0,0,width,height);
    }
    c.scale(height/1000,height/1000);
    c.lineJoin=c.lineCap="round";
    for(let i=0;i<6;i++){
      const v=t*.135+.85*i;
      haze(c,w*(.14*i+.13*sin(v)),525+132*sin(v*.35+16*i),310,34,"#c0d6e511");
    }
    if(!close) {
      lantern(c,w,t,false);
      lantern(c,w,t,true);
    }
    if(court) {
      c.drawImage(court.canvas,0,0,w,1000);
    } else {
      reflection(c,w,t,strength);
      const plate=min(450,w*.55);
      anchor={palm:drawSchool(c,w,t),x:w*.7,y:785-.462*plate,plate};
    }
    if(!reduced) {
      for(const strong of [false,true])gust(c,...anchor.palm,anchor.x,anchor.y,t,strong);
    }
    // Wind lifts the dust near the hand. No incremental state, so scrubbing
    // backward or jumping to a cue produces exactly the same frame.
    const air=33*ease((t-4.8)*2.6)+77*ease((t-9.32)*4.45);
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
    return {left:anchor.x*100/w,top:anchor.y/10,size:anchor.plate/10,shot:anchor.shot??"wide"};
  };
}
