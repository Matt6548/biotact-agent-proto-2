import {torsoFrame} from "../core/body-direction.js";

const seen = p => Number.isFinite(p?.visibility) && p.visibility >= .65 &&
  Number.isFinite(p.x) && p.x >= 0 && p.x <= 1 &&
  Number.isFinite(p.y) && p.y >= 0 && p.y <= 1;
const xyz = p => Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const length = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// With cropped hips we know the shoulder axis but not torso pitch. Use
// camera-down projected perpendicular to that axis. Do not invent hip points.
function shouldersOnly(a,b,span) {
  const x=(b.x-a.x)/span, y=(b.y-a.y)/span, z=(b.z-a.z)/span;
  const horizontal=Math.hypot(x,z);
  if (Math.abs(x)<.5) return null;
  return {project(w,s) {
    const dx=w.x-s.x, dy=w.y-s.y, dz=w.z-s.z;
    const side=x*dx+y*dy+z*dz;
    return {side,vertical:(side*y-dy)/horizontal,
      forward:Math.sign(x)*(z*dx-x*dz)/horizontal};
  }};
}

const minShoulderWidth=.08;
function shoulderWidth(image,aspect) {
  const a=image?.[11], b=image?.[12];
  if(!seen(a)||!seen(b)||!Number.isFinite(aspect)||aspect<=0)return null;
  return Math.hypot(a.x-b.x,(a.y-b.y)/aspect);
}

// Give framing advice only when both shoulders are genuinely visible.
export function smallInFrame(frame,aspect) {
  const width=shoulderWidth(frame.landmarks,aspect);
  return width!==null && width<minShoulderWidth;
}

export function wrists(frame, aspect) {
  const image = frame.landmarks, world = frame.worldLandmarks;
  const a = image?.[11], b = image?.[12];
  const width=shoulderWidth(image,aspect);
  if (width===null || width<minShoulderWidth || Math.abs(b.x-a.x) < .8*width) return null;
  const sign = Math.sign(a.x-b.x);
  const left = world?.[11], right = world?.[12];
  const span = xyz(left) && xyz(right) ? length(left,right) : 0;
  const hips = seen(image[23]) && seen(image[24]) && xyz(world?.[23]) && xyz(world?.[24]);
  let basis;
  if (span>.12) {
    basis = hips ? torsoFrame(world,image) : shouldersOnly(left,right,span);
    if (!basis?.project || basis.stance) return null;
  } else if (left || right) return null;

  return [11,12].map(i => {
    const s = image[i], w = image[i+4];
    if (!seen(w)) return null;
    const shoulder=world?.[i], wrist=world?.[i+4], elbow=world?.[i+2];
    if (basis && xyz(wrist)) {
      const p=basis.project(wrist,shoulder);
      if (Math.abs(p.forward/span)>=3) return null;
      const forearm = seen(image[i+2]) && xyz(elbow) ? length(elbow,wrist)/span : null;
      // Optional corroboration for a short, non-extinguishing lean. The
      // elbow is projected in the same reference frame as the wrist. Also
      // require the camera to see the lateral displacement, not just a
      // change in reconstructed world positions.
      const elbowX=forearm===null ? null : sign*basis.project(elbow,shoulder).side/span;
      const imageX=(s.x-w.x)/width;
      return {x:sign*p.side/span,y:-p.vertical/span,z:p.forward/span,
        width,forearm,elbowX,imageX,sign,basis:hips ? "torso" : "shoulders"};
    }
    // Image-only and depth-only traces. Express screen offsets in the
    // shoulder frame to remove translation, scale and in-plane roll.
    const dx=(s.x-w.x)/width, dy=(w.y-s.y)/aspect/width;
    const ex=sign*(a.x-b.x)/width, ey=sign*(a.y-b.y)/aspect/width;
    const depth=(shoulder?.z-wrist?.z)/span;
    const z=basis && Number.isFinite(depth) && Math.abs(depth)<3 ? depth : null;
    return {x:dx*ex-dy*ey,y:dy*ex+dx*ey,z,width,sign,basis:"image",
      yaw:basis ? (left.z-right.z)/span : null};
  });
}

// Partial 3D lacks the wrist position needed to undo yaw. When the shoulders
// rotate in depth and both hands drift together, motion is ambiguous. Never
// apply this veto to fully reconstructed arms or to a single independent sweep.
export function ambiguousTurn([a,b],[c,d]) {
  if (a?.yaw==null || b?.yaw==null || c?.yaw==null || d?.yaw==null) return false;
  const first=c.x-a.x, second=d.x-b.x;
  const common=Math.abs((first+second)/2);
  if (!common || Math.abs(c.yaw-a.yaw)<=.1*common) return false;
  const vertical=(c.y-a.y)-(d.y-b.y);
  const reach=[a,b,c,d].every(p=>p.z!==null) ? (c.z-a.z)-(d.z-b.z) : 0;
  return Math.hypot(first-second,vertical,reach)<.2*common;
}
