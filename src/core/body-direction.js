// Pose world coordinates: y increases downwards. Rebuild the basis on each
// observation: torso translations and rotations must not become arm travel.
const sub = (a,b) => ({x:a.x-b.x, y:a.y-b.y, z:a.z-b.z});
const scale = (v,k) => ({x:v.x*k, y:v.y*k, z:v.z*k});
const dot = (a,b) => a.x*b.x + a.y*b.y + a.z*b.z;
const midpoint = (a,b) => scale(sub(a, scale(b,-1)), .5);
function unit(v) {
  const length = Math.hypot(v.x,v.y,v.z);
  return Number.isFinite(length) && length > 1e-6 ? scale(v,1/length) : null;
}

export function torsoFrame(world, landmarks) {
  for (const i of [11,12,23,24]) {
    const p = world[i];
    if (!p || ![p.x,p.y,p.z].every(Number.isFinite) || !(landmarks[i]?.visibility >= .65))
      return {reason:"body-geometry"};
  }
  const lateral = unit(sub(world[12],world[11]));
  if (!lateral) return {reason:"body-geometry"};
  const axis = sub(midpoint(world[11],world[12]),midpoint(world[23],world[24]));
  const up = unit(sub(axis,scale(lateral,dot(axis,lateral))));
  if (!up) return {reason:"body-geometry"};
  const n = {
    x:lateral.y*up.z-lateral.z*up.y,
    y:lateral.z*up.x-lateral.x*up.z,
    z:lateral.x*up.y-lateral.y*up.x,
  };
  // A tracked lean is still a valid observation, but never a valid stance
  // for a confirmation. Veto the entire attempted movement across it.
  const stance = -up.y < Math.SQRT1_2 ? "stand-upright" : Math.abs(n.z) < .5 ? "face-camera" : null;
  // Input reflection can reverse the cross product. The exercise always
  // faces the lens, so orient the normal into the camera-facing half-space.
  const front = n.z > 0 ? scale(n,-1) : n;
  return {
    stance,
    project(wrist,shoulder) {
      const v = sub(wrist,shoulder);
      return {stance,side:dot(v,lateral), vertical:dot(v,up), forward:dot(v,front)};
    }
  };
}

export function forwardTravel(start,end,minTravel) {
  const advance = end.forward-start.forward;
  const transverse = Math.hypot(end.side-start.side,end.vertical-start.vertical);
  return {
    advance, transverse,
    ok:end.forward>0 && advance>=minTravel && advance>transverse,
  };
}
