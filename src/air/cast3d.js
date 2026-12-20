// Original three-dimensional school cast. Units are metres in the virtual
// courtyard. Local +X faces the wick. All motion is sampled at film time.
import * as THREE from "three";
import {formAt,rise} from "./technique.js";

const {sin, cos, PI, sqrt, min, max} = Math;
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const cloth = new THREE.MeshStandardMaterial({
  vertexColors:true, roughness:.87, metalness:.04, side:THREE.DoubleSide
});
const palettes={
  master:{outer:0x28546a, shade:0x10273c, turn:0x467586, piping:0xf0bc6d, edge:0xac713d, sash:0xb84229},
  jade:  {outer:0x51807c, shade:0x1f3842, turn:0x7d9e8f, piping:0xe0c58b, edge:0x946744, sash:0xb38f58},
  rust:  {outer:0x99574b, shade:0x422d38, turn:0xb07861, piping:0xd7b68a, edge:0x945338, sash:0x594242}
};
const boot=0x192331, glove=0x394558, inlay=0xe5b777;
const cache=new Map();

// Batch pattern pieces on each bone into one indexed surface. Rings are
// elliptical sections cut through a garment, with angular pleats and hems.
class Pattern {
  xyz=[]; rgb=[]; index=[];
  point(x,y,z,color,light=1) {
    this.xyz.push(x,y,z);
    const c=new THREE.Color(color);
    this.rgb.push(c.r*light,c.g*light,c.b*light);
  }
  grid(rows,cols,point,wrap=false) {
    const start=this.xyz.length/3;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      point(i,j);
      if(j===0 || (!wrap && i===cols-1))continue;
      const k=start+(j-1)*cols+i, n=i===cols-1?k-i:k+1;
      this.index.push(k,k+cols,n,n,k+cols,n+cols);
    }
  }
  rings(color,rows,fold=.04,n=24) {
    this.grid(rows.length,n,(i,j)=>{
      const [y,rx,rz,x=0,z=0,shade=1,drape=0,tilt=0,tint=color]=rows[j];
      const a=2*PI*i/n, wave=cos(a*7+y*7)+.57*sin(4*a-y*15)+.41*cos(10*a-y*4);
      const m=1+fold*wave;
      this.point(x+rx*m*cos(a),y+drape*cos(a)+tilt*sin(a),z+rz*m*sin(a),tint,
        shade*(1+fold*wave*2.3));
    },true);
  }
  // Follow the chest or the edge of a loose outer panel.
  panel(rows,colors) {
    this.grid(rows.length,colors.length,(i,j)=>{
      const [x,y,z,dx,dy,dz]=rows[j], f=i/(colors.length-1)-.5;
      this.point(x+dx*f,y+dy*f,z+dz*f,colors[i],.92+.08*cos(j*2));
    });
  }
  geometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}
function node(parent,name) {
  const part=new THREE.Group();
  part.name=name;
  parent.add(part);
  return part;
}
function garment(parent,id,cut){
  if(!cache.has(id)) {
    const p=new Pattern();
    cut(p);
    cache.set(id,p.geometry());
  }
  const piece=new THREE.Mesh(cache.get(id),cloth);
  piece.name=id;
  parent.add(piece);
  return piece;
}

function jacket(p,c) {
  p.rings(c.outer,[
    [-.085,.132,.168,0,0,.53],[-.025,.135,.168,0,0,.78],[.089,.124,.154],
    [.134,.135,.18,0,0,1.12,-.014,.018],[.158,.137,.168,0,0,.65,-.018,.009],
    [.205,.129,.176],[.312,.145,.197,.004],[.409,.157,.222,.012],
    [.487,.143,.235,.005],[.53,.118,.205,0,0,.89],
    [.549,.108,.151],[.568,.075,.081,0,0,.62]],.045,36);
  // Two overlapping diagonal facings, each running up over a clavicle.
  for(const s of [1,-1]){
    const offset=s===1?0:.01;
    p.panel([
      [.061+offset,.09,-s*.16,.054,0,s*.026],
      [.135+offset,.174,-s*.082,.058,0,s*.087],
      [.166+offset,.289,-s*.009,.008,0,s*.078],
      [.187+offset,.384,s*.049,-.016,0,s*.087],
      [.162+offset,.465,s*.107,-.032,.004,s*.067],
      [.078,.54,s*.128,-.012,.015,s*.095],
      [-.012,.572,s*.104,-.024,-.025,s*.078],
      [-.091,.56,s*.072,-.047,-.022,s*.062]
    ],[c.edge,c.piping,c.shade,c.shade,c.shade,c.outer,c.edge,c.piping]);
  }
  // Wrapped collar. Keep the neck covered when the head turns.
  p.rings(c.turn,[
    [.456,.094,.144],[.487,.142,.19,.021,0,.58,-.042,-.009],
    [.508,.157,.183,.013,0,1,-.041,-.008],
    [.518,.144,.176,0,0,.63,-.03,-.008,c.shade],
    [.539,.149,.165,0,0,.9,-.019,.01],
    [.552,.15,.163,0,0,.98,-.024,.016,c.piping],
    [.561,.142,.157,0,0,.72,-.023,.011,c.shade],
    [.603,.127,.135,0,0,.85,-.026,0,c.shade],
    [.632,.088,.09,0,0,.5]
  ],.046,32);
}

function belt(p,c) {
  // Corded sash with layered piping at the waist.
  p.rings(c.sash,[
    [.013,.134,.17,0,0,.62,-.009,.002,c.shade],
    [.022,.154,.194,0,0,1,-.01,.004,c.edge],
    [.029,.155,.195,0,0,.92,-.01,.004,c.piping],
    [.038,.157,.196,0,0,.71,-.01,.004],
    [.064,.151,.19,0,0,.84,-.01,-.012],
    [.071,.158,.194,0,0,1.2,-.018,-.011],
    [.1,.148,.189,0,0,.94,-.019,.005],
    [.104,.148,.188,0,0,1,-.019,.005,c.piping],
    [.114,.127,.17,0,0,.77,-.019,.005,c.edge]
  ],.009,32);
  // Knot and an ornamental braided drop at the exposed hip.
  p.rings(c.sash,[[.011,.013,.01,-.045,.19],[.028,.042,.025,-.045,.19],
    [.073,.048,.035,-.045,.19],[.087,.027,.025,-.045,.19],[.09,.01,.016,-.045,.19]],.085);
  p.rings(c.edge,[[.025,.008,.009,-.045,.216],[.054,.031,.017,-.045,.216,1,0,0,c.piping],
    [.083,.007,.007,-.045,.216]],.015,8);
}

function headdress(p,c,master) {
  // An unbroken cloth veil. There is deliberately no face mesh underneath.
  p.rings(0x131e30,[
    [-.064,.074,.079],[-.017,.115,.109,.002],
    [.013,.129,.119,.004],[.062,.129,.109,.014],[.098,.127,.106,.016],
    [.151,.122,.112,.008],[.19,.105,.103,.003],[.224,.07,.064],[.236,.002,.002]
  ],.017,30);
  // Half-shell stitched hood around the back and sides of the head.
  const back=[[-.06,.147,.143,.87],[.006,.146,.14,1],[.08,.143,.133,1.18],
    [.125,.138,.126,1.07],[.164,.136,.123,.87],[.205,.105,.1,.37],[.24,.048,.049,.12],[.249,.002,.002,0]];
  p.grid(back.length,27,(i,j)=>{
    const [y,w,d,a0]=back[j],a=a0+(2*PI-2*a0)*i/26;
    const f=sin(8*a+8*y),r=1+.032*f;
    p.point(w*r*cos(a)-.009,y,d*r*sin(a),i===0 || i===26 ? c.turn : c.outer,.82+.13*f);
  });
  p.rings(0x303f53,[
    [-.038,.135,.124,0,0,.7,-.014],[.003,.146,.127,.005,0,1,-.016,.006],
    [.018,.142,.124,.008,0,.48,-.012,.008],
    [.045,.142,.125,.008,0,.97,-.018,.005],
    [.062,.14,.123,.007,0,.58,-.014,.006],
    [.088,.14,.117,.008,0,.85,-.005,-.009],
    [.096,.13,.115,.016,0,1,-.006,-.008]
  ],.018,32);
  p.rings(master?c.shade:c.sash,[
    [.141,.142,.127,0,0,.66,-.009,-.007],
    [.15,.148,.13,0,0,.92,-.01,-.01,c.edge],
    [.156,.147,.132,0,0,1,-.01,-.01],
    [.192,.131,.118,0,0,1.1,-.015,.004],
    [.199,.121,.109,0,0,1,-.015,.004,c.piping]
  ],.012,32);
  p.rings(c.outer,[[.176,.097,.094],[.197,.118,.111],[.219,.11,.101],
    [.243,.074,.066],[.252,.041,.039],[.256,.001,.001]],.015,28);
  if(!master)return;
  // Split-reed conical hat, dark underside and lacquered rolled brim.
  const reed=[[.133,.082,.088,0x291e1c],[.13,.131,.14,0x362724],[.148,.273,.272,0x4e3122],
    [.145,.316,.312,0x271b1b],[.152,.32,.316,c.piping],[.161,.318,.314,0x49261b],
    [.166,.309,.306,c.edge],[.207,.222,.22,0xa86630],[.246,.15,.15,0xc78949],
    [.306,.062,.06,0xb47139],[.316,.051,.05,c.shade],[.331,.032,.031,c.shade],[.335,.002,.002,c.piping]];
  p.grid(reed.length,96,(i,j)=>{
    const [y,w,d,col]=reed[j],a=i*PI/48;
    const rib=i%3===0 && j>5 && j<10;
    const shade=1-.34*(+rib)+.09*cos(a*32)+.045*sin(17*a);
    p.point(w*cos(a)-.019,y-.038*w*cos(a)+.016*w*cos(2*a)+(rib ? .003:0),d*sin(a),col,shade);
  },true);
}

function sleeve(p,c) {
  p.rings(c.outer,[
    [-.43,.004,.004,0,0,.45],[-.403,.077,.078,0,0,.58,.003,.01],
    [-.353,.114,.111,.004,0,.94,-.012,.019],
    [-.335,.108,.105,0,0,.77,-.022,.012],
    [-.317,.103,.107,.004,0,.6,.017,.002],
    [-.282,.115,.103,.004,0,1.14,.012,-.009],
    [-.225,.117,.107,0,0,.88,-.023,-.021],
    [-.19,.119,.116,0,0,.96,-.009,.007],
    [-.143,.125,.115,0,0,.86,.014,.006],
    [-.09,.132,.127,0,0,.95,.021,.01],
    [-.032,.129,.127],[.04,.113,.115],[.086,.082,.081],[.115,.03,.03],[.118,.002,.002]
  ],.066,30);
  // A fabric shoulder yoke with contrast hems.
  p.rings(c.shade,[
    [-.124,.138,.136,0,0,.93,.016,0,c.edge],
    [-.115,.139,.137,0,0,1,.016,0,c.piping],
    [-.106,.139,.137,0,0,.86,.016],
    [-.089,.14,.135,0,0,.91,.017,0,c.turn],
    [-.08,.14,.135,0,0,.89,.016],
    [-.01,.137,.134],[.052,.118,.118],[.099,.072,.073,0,0,1,0,0,c.turn],
    [.123,.002,.002]
  ],.027,28);
  // An embroidered flame on a lacquered circular shoulder badge.
  const rings=[[.001,.147,c.shade],[.033,.145,c.shade],[.035,.145,c.edge],
    [.038,.144,c.piping],[.041,.144,c.edge],[.044,.142,c.shade],[.047,.116,c.shade]];
  for (const side of [-1,1]){
    p.grid(rings.length,24,(i,j)=>{
      const [radius,depth,col]=rings[j],a=2*PI*i/24;
      p.point(radius*cos(a),-.017+radius*sin(a),side*depth,col);
    },true);
    p.panel([
      [.002,-.041,side*.148,.001,0,0],[-.001,-.036,side*.148,.021,0,0],
      [-.002,-.025,side*.148,.03,0,0],[-.001,-.014,side*.148,.024,0,0],
      [.005,-.002,side*.148,.012,0,0],[.001,.011,side*.148,.001,0,0]
    ],[c.edge,c.piping,c.piping]);
  }
}

function cuff(p,c) {
  p.rings(c.outer,[
    [-.256,.068,.057,0,0,.55,-.012],
    [-.25,.099,.101,0,0,.62,-.014,0,c.shade],
    [-.234,.101,.107,0,0,.88,-.009,0,c.edge],
    [-.228,.101,.107,0,0,1,-.009,0,c.piping],
    [-.211,.102,.112,0,0,.74,-.014,0,c.shade],
    [-.182,.116,.115,0,0,1,.009,-.016],
    [-.158,.114,.107,0,0,.58,.012,-.018],
    [-.146,.119,.121,0,0,.97,.002,-.012],
    [-.079,.122,.124,0,0,1,-.02,.016],
    [-.024,.116,.119],[.028,.099,.099],[.058,.08,.078],[.074,.005,.005]
  ],.071,28);
  const wrap=[[-.335,.035,.031],[-.31,.046,.038],[-.303,.049,.045,0,0,1,0,0,c.edge]];
  for(let k=0;k<4;k++){
    const y=-.299+.022*k,r=.047+.004*k;
    wrap.push([y,r,r*.89,0,0,.65,.004,.005],[y+.012,r+.003,r*.94,0,0,1.32,.004,.005]);
  }
  wrap.push([-.188,.067,.06]);
  p.rings(glove,wrap,.012);
}

// The knuckles, phalanges and thumb have separate paths. The intermediate
// shape keeps the fingertips outside the glove while closing, then tucks them
// back towards the palm. One indexed mesh per hand, no per-frame rebuilds.
function hand(p,side,grip) {
  p.rings(glove,[
    [-.027,.025,.032],[.003,.034,.041],[.039,.035,.052,0,0,1.07],
    [.072,.028,.052],[.09,.022,.048,.002],[.098,.007,.039]
  ],.012,20);
  for(let k=0;k<4;k++) {
    const z=(1.5-k)*.024*side, len=[.077,.089,.099,.094][k];
    const curl=rise(grip,0,.9+k*.03);
    let x=-.003,y=.076;
    const curve=[];
    for(let j=0;j<=12;j++) {
      const u=j/12;
      // Three smooth bends around the joints, not a scale animation.
      const a=.046+.14*u+curl*(1.24*rise(u,-.14,.18)+1.56*rise(u,.28,.51)+1.12*rise(u,.63,.82));
      if(j>0){x+=sin(a)*len/12;y+=cos(a)*len/12;}
      curve.push({x,y,a});
    }
    p.grid(13,10,(i,j)=>{
      const {x,y,a}=curve[j],v=PI*i/5;
      const r=j===12?.003:j===11?.009:.0145-.003*j/12;
      const tint=j===4||j===8 ? 0x121824 : j===2?0x48546a:glove;
      p.point(x+r*cos(v)*cos(a),y-r*cos(v)*sin(a),
        z*(1+.082*j/12*(1-grip))+r*.87*sin(v),tint,1+.16*cos(v));
    },true);
  }
  const q=rise(grip,.15,1);
  const thumb=[
    [.016,.015,-.022],[.036,.025,-.041],
    [.056-.018*q,.028+.014*q,-.056+.005*q],
    [.076-.031*q,.034+.014*q,-.062+.03*q],
    [.096-.045*q,.039+.010*q,-.065+.059*q],
    [.11-.052*q,.04+.005*q,-.063+.077*q]
  ];
  p.grid(6,12,(i,j)=>{
    const [y,x,z]=thumb[j],v=PI*i/6,r=[.013,.02,.018,.016,.014,.006][j];
    p.point(x+r*cos(v),y+r*sin(v)*q,side*(z+r*sin(v)*(1-q)),glove,j===3?.72:1.1);
  },true);
  // Embroidered bands across the back of the glove.
  for(let k=0;k<3;k++) {
    const y=.019+.009*k;
    p.panel([[-.023,y,-.036,.002,.005,0],[-.037,y+.005,0,0,.005,0],
      [-.023,y,.036,-.002,.005,0]],[0x8c623a,k===1?0xe0b16c:0x6e5643]);
  }
}
function movingHand(parent,label,side) {
  const id=label+" glove";
  if(!cache.has(id)) {
    const shapes=[0,.5,1].map(grip=>{const p=new Pattern();hand(p,side,grip);return p.geometry();});
    const [base,half,closed]=shapes;
    for(const key of ["position","normal"])base.morphAttributes[key]=[half.attributes[key],closed.attributes[key]];
    cache.set(id,base);
  }
  const mesh=garment(parent,id);
  mesh.scale.set(1.18,1.1,1.14);
  return grip=>{
    mesh.morphTargetInfluences[0]=1-Math.abs(2*grip-1);
    mesh.morphTargetInfluences[1]=max(0,2*grip-1);
  };
}

function thigh(p,c) {
  p.rings(c.shade,[
    [-.56,.009,.007],[-.53,.085,.08],[-.492,.117,.116],[-.455,.123,.123],
    [-.414,.12,.119,0,0,1.3,.032,-.008],[-.385,.115,.122,0,0,.72,-.013,-.007],
    [-.351,.134,.126,0,0,1.1,-.018,.014],[-.276,.139,.121],
    [-.131,.133,.116],[-.037,.114,.089],[.01,.071,.064],[.024,.039,.052]
  ],.078,28);
  // The front lap of the split robe follows its own thigh.
  p.rings(c.outer,[
    [-.31,.129,.111],[-.301,.152,.145,0,0,.83,-.01,-.015,c.edge],
    [-.294,.151,.145,0,0,1,-.01,-.015,c.piping],
    [-.278,.147,.141,0,0,.84,-.01,-.015,c.shade],
    [-.264,.148,.143,0,0,1,-.012,-.015,c.turn],
    [-.224,.149,.135],[-.136,.152,.133],[-.093,.142,.125],
    [-.073,.125,.122,0,0,.66,.004,-.014],
    [-.04,.12,.113],[.005,.095,.085],[.028,.061,.057],[.043,.013,.018]
  ],.049,32);
}

function shin(p,c) {
  p.rings(c.shade,[
    [-.385,.066,.069],[-.341,.08,.081],[-.322,.072,.078,0,0,.67,-.021],
    [-.299,.091,.089,0,0,.96,-.007,.008],[-.281,.09,.088,0,0,.57,.002,.001],
    [-.272,.102,.103,0,0,1.24,.018,-.016],
    [-.227,.119,.119,-.006,0,.93,.016],[-.132,.127,.117,-.006],
    [-.094,.118,.112,0,0,.82,.016,.013],[-.055,.119,.123,0,0,1.17,-.014,.007],
    [.014,.117,.108],[.09,.075,.078]
  ],.071,28);
  const rows=[[-.511,.048,.05],[-.456,.062,.061]];
  for(let k=0;k<6;k++){
    const y=-.45+k*.023,r=.067+k*.004;
    rows.push([y,r,r*.92,0,0,.68,-.005,.013],[y+.014,r+.003,r*.95,0,0,1.1,-.005,.013]);
  }
  rows.push([-.304,.095,.087,0,0,1,-.005,.013,c.edge],[-.289,.096,.091,0,0,1,-.005,.013,c.shade]);
  p.rings(0x26364a,rows,.018,22);
}

function slipper(p) {
  p.rings(boot,[
    [0,.001,.001,.071],[.001,.147,.069,.073],
    [.012,.158,.074,.079],[.02,.161,.074,.079,0,1,.006,0,inlay],
    [.026,.16,.075,.078,0,.92,.006],
    [.049,.156,.073,.079,0,1.32,.009],[.068,.15,.068,.073,0,1.18,.004],
    [.078,.123,.067,.052,0,.97,-.003],
    [.106,.087,.066,.014,0,1,-.019],
    [.139,.066,.061],[.156,.063,.062]
  ],.012,26);
}

// Closed robe with a cut-away front, and layered outer skirt. The longer
// back is free to swing with the weight transfer; the short front clears
// the bent lead thigh in the sweeping pose.
function robe(p,c) {
  const rows=[
    [-.475,.392,.254,1.1,c.piping],[-.467,.39,.25,.9,c.edge],
    [-.45,.385,.253,.69,c.shade],[-.44,.384,.254,1,c.turn],
    [-.434,.382,.253,.85,c.shade],[-.411,.379,.25,1,c.outer],
    [-.332,.32,.249,1,c.outer],[-.25,.269,.239,1,c.outer],
    [-.167,.231,.232,.86,c.outer],[-.075,.188,.22,.95,c.outer],
    [.03,.148,.176,.47,c.shade]
  ];
  p.grid(rows.length,56,(i,j)=>{
    const [y,w,d,b,col]=rows[j],a=2*PI*i/56;
    const front=max(0,cos(a)),tail=max(0,-cos(a));
    const f=cos(a*11+y*1.53)+.48*sin(7*a+2*y), r=1+f*.063;
    const drape=-y;
    p.point(w*r*cos(a)-.125*tail*drape,
      y+drape*(.47*front*front-.06*tail+.037*cos(4*a)+.022*cos(6*a)),
      d*r*sin(a),col,b*(.9+.21*f));
  },true);
}

function streamer(p,c,long) {
  p.grid(15,6,(i,j)=>{
    const t=j/14,v=i/5-.5;
    const width=.047+.015*t;
    p.point(-t*(long ? .58:.41)+.05*v*t*t,
      -.15*t-.11*t*t+.041*sin(6*t)+width*v,
      .034*sin(t*4.6)+.026*v*cos(t*7),
      i===0?c.piping:i===5?c.edge:c.sash,.93+.21*cos(8*t+6*v));
  });
}

// Two-link inverse kinematics in stage space. The pole selects the elbow
// or knee side; lengths stay fixed even at maximum extension.
function articulation(parent,id,upper,lower) {
  const hinge=node(parent,id);
  const joint=node(hinge,id+" bend");
  const end=node(joint,id+" end");
  joint.position.y=-upper;
  end.position.y=-lower;
  const axis=V(), bend=V(), x=V(), y=V(), z=V();
  const basis=new THREE.Matrix4();
  const proximal=new THREE.Quaternion(), distal=new THREE.Quaternion(),direction=V();
  function orient(q,axis) {
    y.copy(axis).normalize();
    x.crossVectors(y,z.set(0,0,1)).normalize();
    z.crossVectors(x,y);
    q.setFromRotationMatrix(basis.makeBasis(x,y,z));
  }
  function aim(origin,goal,pole,endQ) {
    const span=max(.0001,min(axis.subVectors(goal,origin).length(),upper+lower-.0001));
    axis.normalize();
    const along=(upper*upper+span*span-lower*lower)/(2*span);
    bend.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize()
      .multiplyScalar(sqrt(max(0,upper*upper-along*along)))
      .addScaledVector(axis,along);
    orient(proximal,bend.negate());
    orient(distal,bend.negate().addScaledVector(axis,-span));
    hinge.position.copy(origin);
    hinge.quaternion.copy(proximal);
    joint.quaternion.copy(proximal).invert().multiply(distal);
    direction.set(0,-1,0).applyQuaternion(distal);
    orientEnd(endQ);
  }
  function orientEnd(q){end.quaternion.copy(distal).invert().multiply(q);}
  return {hinge,joint,end,aim,direction,orientEnd};
}

function costume(root,c,role) {
  const master=role==="master";
  const body=node(root,"Spine"),sash=node(root,"Pelvis");
  garment(sash,role+" belt",p=>belt(p,c));
  const hood=node(body,"Head");
  const skirt=node(root,"Robe");
  const tails=[];
  garment(body,role+" jacket",p=>jacket(p,c));
  garment(hood,role+" headdress",p=>headdress(p,c,master));
  garment(skirt,role+" robe",p=>robe(p,c));
  hood.position.set(.016,.588,0);
  for(let i=0;i<(master?3:1);i++){
    const parent=i===2?hood:sash;
    const tail=garment(parent,role+" ribbon "+i,p=>streamer(p,c,i===0));
    if(i===2)tail.position.set(-.115,.123,.016);
    else tail.position.set(-.046,.056,.202);
    if(!master)tail.scale.setScalar(.74);
    tail.geometry=tail.geometry.clone();
    tail.userData.local=tail.geometry.attributes.position.array.slice();
    tails.push(tail);
  }
  const limbs=[];
  for(const side of [-1,1]) {
    const label=side>0?"near":"far";
    const leg=articulation(root,label+" leg",.46,.466);
    const arm=articulation(root,label+" arm",.339,.315);
    garment(leg.hinge,role+" trousers",p=>thigh(p,c));
    garment(leg.joint,role+" puttees",p=>shin(p,c));
    garment(leg.end,"embroidered slipper",slipper).position.y=-.083;
    garment(arm.hinge,role+" sleeve",p=>sleeve(p,c));
    garment(arm.joint,role+" cuff",p=>cuff(p,c));
    const curl=movingHand(arm.end,label,side);
    limbs.push({side,leg,arm,curl});
  }
  const palm=node(limbs[1].arm.end,"Leading palm");
  palm.position.set(.026,.073,0);
  return {body,hood,skirt,sash,tails,limbs,palm};
}

// Role offsets are applied here, not by the camera or timeline. No animation
// state is integrated, so a seek, replay or dropped render produces one pose.
export function createFighter(role="master") {
  if(!Object.hasOwn(palettes,role))throw Error("Unknown school role");
  const root=new THREE.Group();
  root.name=role;
  const {body,hood,skirt,sash,tails,limbs,palm}=costume(root,palettes[role],role);
  const anchor=V(),tip=V(),pole=V();
  const endQ=new THREE.Quaternion(),straight=new THREE.Quaternion(),twist=new THREE.Quaternion();
  const rotation=new THREE.Euler(),along=V(0,1,0);
  const axis=V(),sideAxis=V(),back=V(),matrix=new THREE.Matrix4();
  function pose(seconds) {
    const f=formAt(seconds,role);
    const {t,guard,ready,step,lift,coil,pelvis,chest,breath,x,y,yaw,hipYaw,lean,
      wave,strike,stroke,fist,preparation,action,recoil,front,rear,wrist,cloth,wind}=f;
    body.position.set(x,y,0);
    body.rotation.set(0,yaw,-lean,"ZYX");
    // The gaze remains on the wick rather than following shoulder rotation.
    hood.rotation.set(.015*wind,-yaw*.90+.06*sin(2*t)*guard,
      lean*.66-.085-.112*rise(t,12.4,13.57)-.028*action,"YZX");
    skirt.position.copy(body.position);
    skirt.rotation.set(.021*wind,hipYaw*.77,-.055-.186*cloth+.021*wind);
    sash.position.copy(body.position);
    sash.rotation.set(.025*wind,hipYaw,-lean*.32);
    for(const [i,tail] of tails.entries()) {
      const upper=i===2;
      const trailing=cloth*(1-.15*i);
      tail.rotation.set(.092*wind,-(upper?.07:hipYaw*.77)+.09*sin(2.6*t+i),
        (upper?.04:i===0?.61:1.02)-trailing*(upper?.29:.51)+.063*sin(t*3.2+i));
      // Delayed travelling folds, constrained at the knot. Each actor owns
      // these few vertices, even when the rest of its costume is shared.
      const attr=tail.geometry.attributes.position;
      const src=tail.userData.local;
      for(let k=0;k<attr.count;k++){
        const u=Math.floor(k/6)/14;
        const pulse=Math.sin(8*t-7*u+i);
        const amplitude=(.018+.044*trailing+.023*recoil)*u;
        attr.setXYZ(k,src[3*k],src[3*k+1]+pulse*amplitude,
          src[3*k+2]+.6*amplitude*cos(7*t-8*u+i));
      }
      attr.needsUpdate=true;
    }
    for(const {side,leg,arm,curl} of limbs) {
      const near=side===1;
      anchor.set(x+side*.096*sin(hipYaw),y-.037,side*.096*cos(hipYaw));
      tip.set(near ? .026+.377*step:-.355,.083+(near ? .098*lift:0),side*.192);
      pole.set(near ? .95:.54,0,near ? .47:-1);
      endQ.setFromEuler(rotation.set(0,near?-.083:.77,near ? .084*lift:0));
      leg.aim(anchor,tip,pole,endQ);
      anchor.copy(near ? front : rear);
      if(near) {
        tip.copy(wrist);
        pole.set(-.38,-1,.36-.16*action);
        endQ.setFromEuler(rotation.set(.022+.185*guard-.18*action,
          -.11-.19*guard+.36*action,-3.04+2.39*guard+.59*wave-.12*coil,"ZYX"));
        curl(.14*(1-guard)+.11*guard*(1-wave)*(1-fist)+fist);
      } else {
        // The guarding arm retracts in a smaller arc, staggered from the drive.
        const retract=chest*.58+action*.42;
        tip.set(x+.084+.241*guard+.083*coil-.194*retract,
          y-.058+.495*guard-.225*retract+.04*preparation,
          -.232+.076*guard-.098*retract+.03*coil);
        pole.set(-.28,-1,-.54);
        endQ.setFromEuler(rotation.set(.08,-.68*guard,-3.06+2.63*guard-1.13*retract,"ZYX"));
        curl(.21+.39*guard+.31*fist);
      }
      arm.aim(anchor,tip,pole,endQ);
      if(near && fist>0) {
        // Align the metacarpals with the forearm under load. Roll around
        // that axis, without twisting the elbow pole or snapping the wrist.
        axis.copy(arm.direction);
        sideAxis.set(0,0,1);
        back.crossVectors(axis,sideAxis).normalize();
        sideAxis.crossVectors(back,axis);
        straight.setFromRotationMatrix(matrix.makeBasis(back,axis,sideAxis));
        straight.multiply(twist.setFromAxisAngle(along,-.86+1.01*strike));
        endQ.slerp(straight,fist);
        arm.orientEnd(endQ);
      }
    }
    return palm;
  }
  pose(0);
  return {root,pose,palm,feet:limbs.map(({leg})=>leg.end)};
}
