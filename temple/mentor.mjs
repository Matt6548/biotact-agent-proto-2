// A small articulated 3-D surface renderer. Both CPU projection and z-buffer
// use the same pose on phones without WebGL. Positive z points to the viewer.
const {sqrt,sin,cos,min,max,PI,abs}=Math;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const mix=(a,b,f)=>add(a,mul(sub(b,a),f));
const unit=a=>mul(a,1/(Math.hypot(...a)||1));
const cross=(a,b)=>[a[1]*b[2]-b[1]*a[2],a[2]*b[0]-b[2]*a[0],a[0]*b[1]-a[1]*b[0]];
const rot=(a,y)=>[a[0]*cos(y)+a[2]*sin(y),a[1],a[2]*cos(y)-a[0]*sin(y)];
const ease=x=>(x=min(1,max(0,x)),x*x*(3-2*x));
const ink=[23,34,43],dark=[14,24,28],cloth=[50,71,79],fold=[35,53,62],
  metal=[160,107,52],gold=[228,172,84],skin=[186,125,94],band=[161,56,37],linen=[184,171,139],steel=[100,119,119];

export function poseAt(time,lesson=1){
 const period=lesson?3.4:4.6,t=time%period/period,side=lesson===2?-1:1;
 const f=ease((t-.16)/(lesson?.21:.49))-ease((t-(lesson?.64:.78))/(lesson?.31:.21));
 const prep=ease(t/.16)*(1-f)*(1-ease((t-.6)/.18));
 const turn=side*(-.33+.76*f-.09*prep);
 const center=[(f-.5)*.17*side,1.055+.017*sin(t*PI*2)-.052*sin(f*PI),0];
 const trunk=(x,y,z)=>add(center,rot([x,y,z],turn));
 const ankle=i=>[i*.455,.13,-i*side*.19];
 const hip=i=>trunk(i*.103,.01,0);
 const knee=i=>{
   const a=hip(i),b=ankle(i),mid=mix(a,b,.51);
   const dir=unit(sub(a,b)),bend=unit(cross(dir,[1,0,0]));
   return add(mid,mul(bend,-sqrt(max(.003,.536**2-Math.hypot(...sub(a,b))**2/4))));
 };
 const arm=i=>{
   const main=i===side,shoulder=trunk(.303*i,.596,.012);
   const goal=main?[i*(-.19+.89*f-.08*prep),1.54+.094*sin(f*PI)+.025*prep,.41+.265*sin(f*PI)]:
     trunk(.125*i,.434,.345);
   const direct=unit(sub(goal,shoulder)),d=min(.697,Math.hypot(...sub(goal,shoulder)));
   const along=(d*d+.363**2-.343**2)/(2*d);
   const outward=unit(cross(cross(direct,[i*.65,-1,-.18]),direct));
   const joint=add(add(shoulder,mul(direct,along)),mul(outward,sqrt(max(0,.363**2-along**2))));
   return [shoulder,joint,add(shoulder,mul(direct,d))];
 };
 return {trunk,center,turn,arm,knee,ankle,hip,side,f,t};
}
export function renderMentor(w,h,pixels,zbuf,time,lesson,yaw=0){
 const scale=min(w/2.25,h/2.39),model=poseAt(time,lesson),{side,trunk,arm,turn,hip,ankle,knee,t,f}=model;
 zbuf.fill(-100);pixels.fill(0);
 function project(p){
   const [x,y,z]=rot(p,yaw),k=scale*6/(6-z);
   return [w*.5+x*k,h*.495-(y-1.145-z*.028)*k,z];
 }
 function tri(a,b,c,color){
   const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
   if(abs(det)<.002)return;
   const x0=max(0,Math.ceil(min(a[0],b[0],c[0]))),x1=min(w-1,Math.floor(max(a[0],b[0],c[0])));
   const y0=max(0,Math.ceil(min(a[1],b[1],c[1]))),y1=min(h-1,Math.floor(max(a[1],b[1],c[1])));
   const p=ey/det,q=-dy/det;
   for(let y=y0;y<=y1;y++){
     let l=((x0-a[0])*ey-(y-a[1])*ex)/det,r=(dx*(y-a[1])-dy*(x0-a[0]))/det;
     for(let x=x0;x<=x1;x++,l+=p,r+=q){
       if(l<-.003||r<-.003||l+r>1.003)continue;
       const index=x+y*w,k=1-l-r,z=k*a[2]+l*b[2]+r*c[2];
       if(z<zbuf[index])continue;zbuf[index]=z;
       const light=k*a[3]+l*b[3]+r*c[3],rim=k*a[4]+l*b[4]+r*c[4],spec=k*a[5]+l*b[5]+r*c[5];
       const at=index*4;
       pixels[at]=color[0]*light+rim*44+spec*1.28;
       pixels[at+1]=color[1]*light+rim*88+spec;
       pixels[at+2]=color[2]*light+rim*106+spec*.65;
       pixels[at+3]=255;
     }
   }
 }
 function ring(a,b,rows,color,folds=0,n=14){
   const axis=unit(sub(b,a)),u=unit(cross(axis,abs(axis[2])>.93?[0,1,0]:[0,0,1])),v=cross(u,axis);
   const metalness=color===metal||color===gold||color===steel;
   let prev;
   for(let j=0;j<rows.length;j++){
     const [at,rx,rz=rx]=rows[j],loc=mix(a,b,at),lo=rows[max(0,j-1)],hi=rows[min(rows.length-1,j+1)];
     const slope=(lo[1]-hi[1])/max(.001,(hi[0]-lo[0])*Math.hypot(...sub(a,b)));
     const pts=[];
     for(let i=0;i<n;i++){
       const theta=i*PI*2/n,cr=cos(theta),sn=sin(theta),fold=folds?sin(theta*6+at*2.4+j*.36):0;
       const dp=add(mul(u,rx*cr),mul(v,rz*sn));
       const normal=rot(unit(add(add(mul(u,cr),mul(v,sn*rx/max(.002,rz))),mul(axis,slope))),yaw);
       const [x,y,z]=normal;
       const brightness=.42+.84*max(0,.66*x+.52*y+.53*z)+.21*max(0,-.72*x+.54*y+.36*z)+fold*folds*.19;
       const rim=max(0,-x*.89+y*.24-z*.32)**4;
       const spec=(metalness?120:21)*max(0,x*.42+y*.4+z*.81)**(metalness?10:16);
       pts.push([...project(add(loc,mul(dp,1+.055*folds*fold))),brightness,rim,spec]);
     }
     if(prev)for(let i=0;i<n;i++){let k=(i+1)%n;tri(prev[i],pts[i],pts[k],color);tri(prev[i],prev[k],pts[k],color)}
     prev=pts;
   }
 }
 function tube(a,b,r,color,end=r){ring(a,b,[[0,.001],[.02,r],[.98,end],[1,.001]],color,0,9)}
 function oval(p,rx,ry,rz,color){
   const arr=[];
   for(let i=0;i<=8;i++){let a=PI*i/8;arr.push([.5-.5*cos(a),max(.0002,rx*sin(a)),max(.0002,rz*sin(a))])}
   ring(add(p,[0,-ry,0]),add(p,[0,ry,0]),arr,color);
 }
 function stripe(a,b,at,size,r,c){tube(mix(a,b,at),mix(a,b,at+size),r,c)}
 for(const i of [-1,1]){
   const a=hip(i),b=knee(i),c=ankle(i);
   oval(add(c,[.04*i,-.058,.071]),.09,.074,.163,dark);
   oval(add(c,[.04*i,-.092,.071]),.093,.032,.167,metal);
   ring(c,b,[[0,.074],[.31,.082],[.71,.105],[1,.113]],ink);
   for(let j=0;j<6;j++)stripe(c,b,.067+j*.091,.066,.081+j*.005,j===0||j===5?metal:fold);
   ring(a,b,[[0,.108],[.21,.154],[.62,.14],[.82,.153],[1,.136]],fold,1,20);
   oval(b,.14,.135,.138,fold);
   ring(b,c,[[0,.139],[.08,.149],[.25,.144],[.32,.11],[.385,.112],[.41,.09]],fold,1,18);
 }
 const top=trunk(0,.706,0),base=trunk(0,-.18,0);
 ring(base,top,[[0,.309,.207],[.07,.302,.19],[.31,.214,.16],[.43,.219,.163],[.7,.291,.193],[.865,.315,.172],[.955,.244,.131],[1,.101,.107]],cloth,.7,30);
 for(const i of [-1,1]){
   const p=trunk(i*.138,.698,.066),m=trunk(.056*i,.52,.181),q=trunk(-i*.163,.167,.142);
   tube(p,m,.048,ink);tube(m,q,.044,ink);
   tube(add(p,[0,0,.044]),add(m,[0,0,.044]),.009,metal);
   tube(add(m,[0,0,.044]),add(q,[0,0,.043]),.009,metal);
 }
 ring(trunk(0,.032,0),trunk(0,.18,0),[[0,.23,.179],[.33,.239,.176],[.69,.232,.178],[1,.227,.166]],band,.34,26);
 for(let i=0;i<2;i++)ring(trunk(0,.045+.119*i,0),trunk(0,.056+.119*i,0),[[0,.238,.184],[1,.236,.184]],gold,0,26);
 oval(trunk(.09,.103,.175),.066,.065,.041,metal);
 for(const i of [-1,1]){
   let s=trunk(.1,.098,.18);
   for(let j=1;j<=5;j++){
     const p=trunk(.1+.026*j*i+.038*sin(j*.8+t*6)*j/5,.08-.086*j+.034*i*j/4,.2+.032*j);
     tube(s,p,.036,j===5?gold:band);s=p;
   }
 }
 const neck=trunk(0,.773,0);
 oval(neck,.116,.162,.116,dark);
 for(let i=0;i<3;i++)oval(trunk(0,.678+.034*i,.016),.192-i*.018,.062,.15,ink);
 const head=(x,y,z)=>add(neck,rot([x,y,z],turn*.49+side*.09));
 oval(head(0,.11,0),.147,.191,.154,dark);
 oval(head(0,.153,.078),.127,.081,.103,skin);
 oval(head(0,.216,-.025),.159,.124,.169,steel);
 oval(head(0,.335,-.086),.079,.078,.089,ink);
 oval(head(0,.294,-.073),.072,.025,.082,metal);
 oval(head(0,.204,.012),.161,.042,.17,ink);
 for(const i of [-1,1]){
   tube(head(i*.015,.176,.185),head(i*.11,.193,.148),.014,dark,.009);
   tube(head(i*.032,.16,.18),head(i*.083,.172,.162),.007,ink);
   oval(head(.055*i,.163,.179),.009,.006,.007,gold);
   tube(head(i*.122,.221,.122),head(i*.15,.029,.063),.022,steel,.006);
 }
 oval(head(0,.059,.071),.151,.099,.135,ink);
 for(const i of [-1,1]){
   tube(head(0,.116,.189),head(i*.125,.114,.128),.007,metal,.004);
   tube(head(0,.011,.195),head(.12*i,.082,.151),.005,fold);
 }
 tube(head(-.019,.206,.183),head(0,.239,.183),.009,gold);
 tube(head(.019,.206,.183),head(0,.239,.183),.009,gold);
 for(const i of [-side,side]){
   const [a,b,c]=arm(i),hand=unit(sub(c,b));
   ring(a,b,[[0,.108],[.21,.137],[.57,.118],[.79,.13],[1,.101]],cloth,1,18);
   oval(a,.13,.129,.144,ink);oval(b,.103,.105,.1,fold);
   for(let j=0;j<3;j++)stripe(a,b,.135+j*.117,.106,.151-j*.004,j===1?metal:ink);
   ring(b,c,[[0,.096],[.18,.098],[.29,.089],[.59,.075],[.93,.057],[1,.052]],ink);
   for(let j=0;j<7;j++)stripe(b,c,.19+.11*j,.085,.099-.0065*j,(j===0||j===6)?metal:linen);
   const palm=add(c,mul(hand,.059));
   oval(palm,.063,.076,.061,skin);
   if(i===side){
     for(let j=-1;j<=2;j++){
       const p=add(palm,[i*.024*j,.029,.011]);
       const distal=add(p,[side*(.027+j*.008),.121-.012*abs(j),.011+.015*sin(t*PI*2)]);
       const mid=add(mix(p,distal,.54),[0,0,.018]);
       tube(p,mid,.016,skin,.013);tube(mid,distal,.014,skin,.01);
     }
     tube(add(palm,[-i*.028,0,.034]),add(palm,[-i*.078,.063,.057]),.021,skin,.013);
   }else for(let j=0;j<4;j++)oval(add(palm,[i*.029*(j-1.5),.03,.041]),.018,.047,.022,skin);
 }
 return project(arm(side)[2]);
}
export function mentorView(canvas){
 const c=canvas.getContext('2d');
 let at=0,frame,depth,seen=-1,yaw=-.18,drag=null,frozen=false,previous=0;
 canvas.onpointerdown=e=>{drag=[e.clientX,yaw];canvas.setPointerCapture(e.pointerId);e.stopPropagation()};
 canvas.onpointermove=e=>{if(drag){yaw=drag[1]+(e.clientX-drag[0])*.016;previous=0}};
 canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
 return {
  reset(){yaw=-.18;seen=-1;previous=0;at=0},
  pause(value){frozen=value},
  draw(now,lesson,low,quiet){
   if(seen!==lesson){seen=lesson;at=0;previous=0}
   if(previous&&now-previous<(low?85:43))return;
   if(!frozen&&!quiet&&previous)at+=min(120,now-previous)/1000;
   previous=now;
   const size=min(low?242:458,max(168,Math.round(canvas.clientWidth*(devicePixelRatio>1?1.5:1.1))));
   if(!frame||size!==canvas.width){
     canvas.width=canvas.height=size;
     frame=c.createImageData(size,size);depth=new Float32Array(size*size);
   }
   const [x,y]=renderMentor(size,size,frame.data,depth,quiet?.57*(lesson?3.4:4.6):at,lesson,yaw);
   c.putImageData(frame,0,0);c.strokeStyle='#ffe2a2ba';c.lineWidth=1.4;
   c.beginPath();c.arc(x,y,size*.057,0,2*PI);c.stroke();
  }
 };
}
