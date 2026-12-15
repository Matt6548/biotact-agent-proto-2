// Low bits in anatomical order: left/right elbow, left/right wrist.
// null is distinct from four visible points (zero).
export function armMask(landmarks) {
  if (!landmarks) return null;
  let mask = 0;
  for (let i = 0; i < 4; i++) {
    const visibility = landmarks[13 + i]?.visibility;
    if (!Number.isFinite(visibility) || visibility < .65 || visibility > 1) mask |= 1 << i;
  }
  return mask;
}
