// A small, self-contained WebGL stage. The mountains remain a painted backcloth.
// Project the palm and the brass tabletop through the *same* lens as the actors.
import * as T from "three";
import {budgetPixelRatio,TRACKING_TIERS} from "../render/tracking-render-budget.js";
import {rise} from "./technique.js";
import {createFighter} from "./cast3d.js";

const {PI,sin,cos,min,max}=Math;
const clamp=x=>max(0,min(1,x));
function groundMap() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1024;
  const c=canvas.getContext("2d");
  let seed=194;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  c.fillStyle="#090f19";
  c.fillRect(0,0,1024,1024);
  for(let i=0;i<8;i++)for(let j=-1;j<4;j++) {
    const x=j*256+i%2*128,y=i*128;
    const tone=Math.floor(random()*10);
    c.fillStyle="rgb("+(28+tone)+","+(38+tone)+","+(51+tone)+")";
    c.fillRect(x+1,y+1,254,126);
    c.fillStyle="#89a6bb44";
    c.fillRect(x+1,y+1,254,2);
  }
  for(let i=0;i<18000;i++){
    c.fillStyle=random()<.5?"#060f211e":"#899faa17";
    c.fillRect(random()*1024,random()*1024,2+random()**4*50,random()*3);
  }
  const tex=new T.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(5,3);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
function shadowMap() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=128;
  const c=canvas.getContext("2d"),g=c.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,"#000107ff");
  g.addColorStop(.56,"#01030ad4");
  g.addColorStop(1,"#04061200");
  c.fillStyle=g;
  c.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}
function altar(scene) {
  const brass=new T.MeshStandardMaterial({color:0xad7937,metalness:.32,roughness:.34});
  const rosewood=new T.MeshStandardMaterial({color:0x482224,roughness:.55});
  const base=new T.Group();
  scene.add(base);
  for(const [bottom,top,y,h,material] of [
    [.39,.41,.035,.07,rosewood],[.412,.41,.076,.012,brass],[.4,.33,.1,.04,rosewood],
    [.32,.27,.14,.04,brass],[.27,.21,.2,.08,rosewood],[.218,.218,.237,.014,brass],
    [.207,.22,.337,.19,rosewood],[.227,.227,.43,.016,brass],[.22,.32,.481,.092,rosewood],
    [.32,.34,.534,.016,brass],[.34,.423,.564,.044,rosewood],[.43,.43,.592,.012,brass],
    [.43,.43,.616,.036,rosewood]
  ]) {
    const mesh=new T.Mesh(new T.CylinderGeometry(top,bottom,h,12),material);
    mesh.position.y=y;
    base.add(mesh);
  }
  return base;
}
// Original camera blocking. Establish the school, then read the shoulder,
// the moving glove and the wick. Flat/low-motion mode holds a wide shot.
export function framing(t,portrait,angle=0,still=false) {
  const p=portrait, orbit=angle*PI/180*(1-.46*p);
  let yaw=.13+.093*sin(.65*t-1.3),d=5.68+.85*p,focusX=0,
    y=1.65+1.82*p,focusY=.91+.13*p,focusZ=0,shot="wide";
  if(still)yaw=.14;
  else if(t>=4.16 && t<6.47){
    shot="palm";
    const move=rise(t,4.16,6.47);
    d=3.29-.21*move+2.43*p;
    focusX=.02+.04*move+.05*p;
    focusY=1.15+.06*move-.04*p;
    y=1.51+.27*p;
    yaw=.36-.21*move;
  }else if(t>=6.47 && t<8.94){
    shot="guard";
    const move=rise(t,6.47,8.94);
    focusX=-.57+.265*p;
    d=1.91-.18*move+1.31*p;
    y=1.53-.09*move;
    focusY=1.385-.032*move;
    focusZ=.099;
    yaw=.99-.37*move;
  }else if(t>=8.94 && t<10.37){
    shot="fist";
    const move=rise(t,8.94,10.37);
    d=2.72+.21*move+2.51*p;
    y=1.135+.20*move+.63*p;
    focusY=1.206-.038*p;
    focusX=.087+.006*p;
    yaw=-.158+.19*move+.25*p;
  }else if(t>=10.37 && t<12.22){
    shot="ember";
    const move=rise(t,10.37,12.22);
    d=1.54+.44*move+.33*p;
    focusX=.8-.104*p;
    focusY=1.32-.099*p;
    focusZ=.275+.226*p;
    y=1.59+.13*move;
    yaw=.89-.31*move;
  }
  return {yaw:yaw+orbit,d,y,focusX,focusY,focusZ,shot};
}

export function createCourtyard(onLoss) {
  const canvas=document.createElement("canvas");
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
  if(!context)return null;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true});
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.1,30);
  const cast=["master","jade","rust"].map(createFighter);
  const floor=groundMap(),shade=shadowMap();
  const terrace=new T.Mesh(new T.PlaneGeometry(20,12),new T.MeshStandardMaterial({map:floor,roughness:.96}));
  terrace.rotation.x=-PI/2;
  scene.add(terrace);
  const trim=new T.Group();
  for(const [z,width,color] of [[.05,.1,0x222537],[.106,.012,0xb69156],[.2,.015,0xa8874c]]) {
    const line=new T.Mesh(new T.PlaneGeometry(20,width),new T.MeshStandardMaterial({color}));
    line.rotation.x=-PI/2;
    line.position.set(0,.002,z);
    trim.add(line);
  }
  scene.add(trim);
  const pedestal=altar(scene);
  for(const root of [...cast.map(f=>f.root),pedestal]){
    root.traverse(mesh=>{if(mesh.isMesh)mesh.castShadow=mesh.receiveShadow=true;});
  }
  terrace.receiveShadow=true;
  const shadows=[...cast.map(f=>f.root),pedestal].map((root,i)=>{
    scene.add(root);
    const diameter=i===3?1.5:1.85;
    const shadow=new T.Mesh(new T.PlaneGeometry(diameter,i===3?1.15:.91),
      new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}));
    shadow.rotation.x=-PI/2;
    scene.add(shadow);
    return shadow;
  });
  const feet=cast.flatMap(f=>f.feet.map(()=>{
    const shadow=new T.Mesh(new T.PlaneGeometry(.7,.34),
      new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}));
    shadow.rotation.x=-PI/2;
    scene.add(shadow);
    return shadow;
  }));
  const seal=new T.Group();
  for(const [inner,outer,parts] of [[.996,1,1],[1.03,1.04,1],[1.061,1.074,72]]) {
    const ring=new T.Mesh(new T.RingGeometry(inner,outer,144),
      new T.MeshBasicMaterial({color:0xe6ab63,transparent:true,opacity:.52}));
    if(parts>1) {
      const idx=ring.geometry.index.array;
      ring.geometry.setIndex(Array.from(idx).filter((_,i)=>i%12<6));
    }
    ring.rotation.x=-PI/2;
    seal.add(ring);
  }
  scene.add(seal);
  scene.add(new T.HemisphereLight(0xfff0de,0x7778a8,1.09));
  const rim=new T.DirectionalLight(0xffcf85,6.6);
  rim.position.set(-3.5,4.4,-4.1);
  rim.castShadow=true;
  rim.shadow.mapSize.set(1024,1024);
  Object.assign(rim.shadow.camera,{left:-4.7,right:4.7,top:4.2,bottom:-3.2,near:.5,far:16});
  rim.shadow.camera.updateProjectionMatrix();
  rim.shadow.bias=-.00032;
  rim.shadow.normalBias=.009;
  rim.shadow.radius=2.8;
  const key=new T.DirectionalLight(0xaccaff,1.54);
  key.position.set(3,4,3);
  const fire=new T.PointLight(0xff9a43,2.3,4,1.65);
  const sky=new T.DirectionalLight(0xa8d8ff,1.48);
  sky.position.set(2,1,-4);
  scene.add(rim,key,sky,fire);
  const v=new T.Vector3();
  const project=v=>[(.5+.5*v.x)*camera.aspect*1000,(.5-.5*v.y)*1000];
  let budget=Infinity;
  function draw(t,w,h,strength,angle,still) {
    const scale=budgetPixelRatio(w,h,1,budget);
    const rw=max(1,Math.floor(w*scale)),rh=max(1,Math.floor(h*scale));
    if(rw!==canvas.width||rh!==canvas.height)renderer.setSize(rw,rh,false);
    const aspect=w/h, portrait=clamp((1.46-aspect)/.82);
    const lens=framing(t,portrait,angle,still);
    const {yaw,d,y:eye,focusX,focusY,focusZ,shot}=lens;
    camera.aspect=aspect;
    camera.fov=31+portrait*4;
    camera.position.set(focusX+d*sin(yaw),eye,focusZ+d*cos(yaw));
    camera.lookAt(focusX,focusY,focusZ);
    camera.updateProjectionMatrix();
    const [master,a,b]=cast.map(f=>f.root);
    a.visible=b.visible=shot==="wide";
    for(const i of [1,2]){
      shadows[i].visible=feet[i*2].visible=feet[i*2+1].visible=a.visible;
    }
    master.position.set(-.71+.29*portrait,0,.21*portrait);
    master.rotation.y=-.11;
    const spread=min(2.55,aspect*1.37+.065);
    const depth=1.84+portrait*1.41;
    a.scale.setScalar(.87-.10*portrait);
    b.scale.copy(a.scale);
    a.position.set(-(1-portrait)*spread-.14*depth-.12*portrait,0,-depth);
    b.position.set(spread-.14*depth+.035*portrait,0,-depth);
    a.rotation.y=-.6;
    b.rotation.y=PI+.74;
    terrace.position.z=5.31-depth;
    trim.position.z=terrace.position.z-6;
    pedestal.position.set(.989-.29*portrait,0,.34+.235*portrait);
    pedestal.scale.setScalar(1-.12*portrait);
    seal.position.copy(master.position);
    seal.position.y=.004;
    for(const [i,root] of [master,a,b,pedestal].entries()) {
      shadows[i].position.copy(root.position);
      shadows[i].position.y=.008;
    }
    for(const [i,fighter] of cast.entries()){
      fighter.pose(t);
      for(const [side,ankle] of fighter.feet.entries()) {
        const foot=feet[i*2+side];
        ankle.getWorldPosition(foot.position);
        foot.material.opacity=clamp(1-(foot.position.y/fighter.root.scale.y-.083)*8);
        foot.position.y=.01;
      }
    }
    fire.position.copy(pedestal.position);
    fire.position.y=1.39*pedestal.scale.y;
    fire.intensity=strength*(3.95+.13*sin(t*13)+.08*sin(t*32));
    renderer.render(scene,camera);
    const palm=project(cast[0].palm.getWorldPosition(v).project(camera));
    v.copy(pedestal.position); v.y=.634*pedestal.scale.y;
    const [x,y]=project(v.project(camera));
    v.copy(pedestal.position); v.y=1.26*pedestal.scale.y;
    const plate=(y-project(v.project(camera))[1])/.462;
    return {palm,x,y:y-.462*plate,plate,shot};
  }
  canvas.addEventListener("webglcontextlost",onLoss,{once:true});
  return {canvas,draw,
    reduceResolution(){renderer.shadowMap.enabled=false;budget=TRACKING_TIERS.find(tier=>tier.name==="balanced").maxPixels;},
    dispose(){
      canvas.removeEventListener("webglcontextlost",onLoss);
      rim.shadow.dispose();
      const resources=new Set([shade,floor]);
      scene.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);}});
      for(const resource of resources)resource.dispose();
      renderer.dispose();
    }
  };
}
