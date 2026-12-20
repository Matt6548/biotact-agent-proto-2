// A small, self-contained WebGL stage. The mountains remain a painted backcloth.
// Project the palm and the brass tabletop through the *same* lens as the actors.
import * as T from "three";
import {budgetPixelRatio,TRACKING_TIERS} from "../render/tracking-render-budget.js";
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
export function createCourtyard(onLoss) {
  const canvas=document.createElement("canvas");
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
  if(!context)return null;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true});
  renderer.setClearColor(0,0);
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
  scene.add(new T.HemisphereLight(0xfff3eb,0x866b90,1.47));
  const rim=new T.DirectionalLight(0xffd79a,4.7);
  rim.position.set(-3,2.6,-3.4);
  const key=new T.DirectionalLight(0xcce3ff,1.7);
  key.position.set(3,4,3);
  const fire=new T.PointLight(0xff9a43,2.3,4,1.65);
  scene.add(rim,key,fire);
  const v=new T.Vector3();
  const project=v=>[(.5+.5*v.x)*camera.aspect*1000,(.5-.5*v.y)*1000];
  let budget=Infinity;
  function draw(t,w,h,strength,angle,still) {
    const scale=budgetPixelRatio(w,h,1,budget);
    const rw=max(1,Math.floor(w*scale)),rh=max(1,Math.floor(h*scale));
    if(rw!==canvas.width||rh!==canvas.height)renderer.setSize(rw,rh,false);
    const aspect=w/h, portrait=clamp((1.46-aspect)/.82);
    const yaw=.14+(.073*(still?0:sin(t*.46-1.2))+angle*PI/180)*(1-.46*portrait);
    const distance=5.66+.85*portrait;
    camera.aspect=aspect;
    camera.fov=31+portrait*4;
    camera.position.set(distance*sin(yaw),1.63+1.82*portrait,distance*cos(yaw));
    camera.lookAt(0,.91+.13*portrait,0);
    camera.updateProjectionMatrix();
    const [master,a,b]=cast.map(f=>f.root);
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
    pedestal.position.set(1.06-.33*portrait,0,.34+.235*portrait);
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
    fire.position.y=1.39;
    fire.intensity=strength*(2.9+.13*sin(t*13)+.08*sin(t*32));
    renderer.render(scene,camera);
    const palm=project(cast[0].palm.getWorldPosition(v).project(camera));
    v.copy(pedestal.position); v.y=.634*pedestal.scale.y;
    const [x,y]=project(v.project(camera));
    v.copy(pedestal.position); v.y=1.26*pedestal.scale.y;
    const plate=(y-project(v.project(camera))[1])/.462;
    return {palm,x,y:y-.462*plate,plate};
  }
  canvas.addEventListener("webglcontextlost",onLoss,{once:true});
  return {canvas,draw,
    reduceResolution(){budget=TRACKING_TIERS.find(tier=>tier.name==="balanced").maxPixels;},
    dispose(){
    canvas.removeEventListener("webglcontextlost",onLoss);
      const resources=new Set([shade,floor]);
      scene.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);}});
      for(const resource of resources)resource.dispose();
      renderer.dispose();
    }
  };
}
