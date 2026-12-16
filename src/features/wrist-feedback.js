// Display only. Retain one relative sample per side, never camera images.
const visible = p => Number.isFinite(p?.visibility) && p.visibility >= .65 &&
  p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 &&
  Number.isFinite(p.x) && Number.isFinite(p.y);

function relative(frame, shoulder) {
  const a = frame.landmarks?.[shoulder], b = frame.landmarks?.[shoulder+4];
  if (!visible(a) || !visible(b)) return null;
  const s = frame.worldLandmarks?.[shoulder], w = frame.worldLandmarks?.[shoulder+4];
  const z = Number.isFinite(s?.z) && Number.isFinite(w?.z) ? w.z-s.z : null;
  return {x:b.x-a.x, y:b.y-a.y, z};
}

export class WristSignal {
  clear() {
    this.points = null;
    this.time = undefined;
    this.tilt = 0;
  }

  sample(frame, now) {
    const t = frame.timestampMs, gap = t-this.time;
    if (!Number.isFinite(t) || !Number.isFinite(now) || now<t || now-t>180 || gap<=0) {
      this.clear();
      return;
    }
    const points = [relative(frame,11), relative(frame,12)];
    let strongest = 0;
    if (gap<=180) points.forEach((p,i) => {
      const prev = this.points[i];
      if (!p || !prev) return;
      const dx = prev.x-p.x, dy = p.y-prev.y;
      const dz = p.z===null || prev.z===null ? 0 : (p.z-prev.z)*.35;
      const speed = Math.hypot(dx,dy,dz)*1000/gap;
      const amount = Math.min(1, Math.max(0,(speed-.14)/.72));
      const direction = Math.abs(dx)>Math.max(Math.abs(dy),Math.abs(dz)) ? Math.sign(dx) : (i ? -1 : 1);
      if (amount>Math.abs(strongest)) strongest = direction*amount;
    });
    this.points = points;
    this.time = t;
    this.tilt = strongest;
  }

  value(now) {
    const age = now-this.time;
    return age>=0 && age<180 ? this.tilt*Math.min(1,(180-age)/100) : 0;
  }
}
