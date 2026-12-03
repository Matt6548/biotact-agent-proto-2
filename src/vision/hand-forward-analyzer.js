/**
 * EXPERIMENTAL: a conservative visual hand-approach gesture heuristic.
 * Monocular hand landmarks cannot establish a punch, real force, depth or airflow.
 * A complete, coherent expansion followed by retraction is required; uncertain
 * or ambiguous inputs produce neutral feedback rather than a strike.
 */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const within = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const MAX_GAP_MS = 180;
const MIN_PALM_WIDTH = .028, MIN_PALM_HEIGHT = .035;
// Conservative re-acquisition after OBSERVED multiple hands, not identity tracking.
const AMBIGUITY_SETTLE_MS = 650;
// A bounded timing allowance compensates for sparse samples, not slow motion.
const windowMs = cadence => clamp(650 + 5 * Math.max(0,cadence-33),650,1250);

function handGeometry(points) {
  if (!Array.isArray(points) || points.length !== 21 || points.some((p) =>
    !p || !within(p.x, -0.04, 1.04) || !within(p.y, -0.04, 1.04) || !Number.isFinite(p.z))) return null;
  const core = [0, 5, 9, 17].map((i) => points[i]);
  if (core.some((p) => !within(p.x, 0.025, .975) || !within(p.y, .025, .975))) return null;
  const width = dist(points[5], points[17]);
  const height = dist(points[0], points[9]);
  if (!within(width, MIN_PALM_WIDTH, .62) || !within(height, MIN_PALM_HEIGHT, .67) ||
      !within(width / height, .42, 2.45)) return null;
  const center = {x:(points[0].x+points[5].x+points[9].x+points[17].x)/4,
    y:(points[0].y+points[5].y+points[9].y+points[17].y)/4};
  if (!within(center.x, .12, .88) || !within(center.y, .12, .88)) return null;
  return {center, width, height, scale: Math.sqrt(width * height)};
}

// Advisory only: never infer size from a missing hand or admit rejected input.
export function inspectHandFraming(hands) {
  if (!Array.isArray(hands) || hands.length === 0) return {hint:'not-visible'};
  if (hands.length !== 1) return {hint:'ambiguous'};
  const p=hands[0];
  if (!Array.isArray(p)||p.length!==21||p.some(v=>!v||!within(v.x,-.04,1.04)||!within(v.y,-.04,1.04)||!Number.isFinite(v.z))) return {hint:'uncertain'};
  const core=[0,5,9,17].map(i=>p[i]);
  if(core.some(v=>!within(v.x,.025,.975)||!within(v.y,.025,.975))) return {hint:'uncertain'};
  const width=dist(p[5],p[17]),height=dist(p[0],p[9]);
  const cx=core.reduce((s,v)=>s+v.x,0)/4,cy=core.reduce((s,v)=>s+v.y,0)/4;
  const validShape=within(width/height,.42,2.45)&&within(cx,.12,.88)&&within(cy,.12,.88)&&width<=.62&&height<=.67;
  return {hint:validShape&&(width<MIN_PALM_WIDTH||height<MIN_PALM_HEIGHT)?'too-small':handGeometry(p)?'within-geometry':'uncertain',width,height};
}

export class HandForwardAnalyzer {
  constructor({ mirrorX = true } = {}) {
    this.mirrorX = !!mirrorX;
    this.resetMotionState();
  }
  resetMotionState() {
    this.prev = null;
    this.phase = 'idle';
    this.riseFrames = 0;
    this.riseBase = null;
    this.startScale = 0;
    this.startCenter = null;
    this.startedAt = 0;
    this.peakScale = 0;
    this.retractFrames = 0;
    this.lastStrikeAt = -Infinity;
    this.maxLateral = 0;
    this.peakCenter = null;
    this.cadenceMs = 33;
    this.lastFrameAt = null;
    this.ambiguityRecovery = null;
  }
  reject(reason, keepRecoveryAnchor = false) {
    const lastStrikeAt = this.lastStrikeAt;
    const lastFrameAt = this.lastFrameAt;
    const recovery = this.ambiguityRecovery;
    this.resetMotionState();
    // Missing/invalid/rewound frames never clear a known ambiguity or accrue
    // settling time. Explicit session reset is the only external reset.
    if(recovery) this.ambiguityRecovery = keepRecoveryAnchor ? recovery : {anchor:null,lastAt:null};
    this.lastFrameAt = lastFrameAt;
    this.lastStrikeAt = lastStrikeAt; // a lost hand must not bypass cooldown
    return {quality:{ok:false,reasons:[reason]}, strike:null, previewMotion:null, metrics:null, trackingReset:true};
  }
  visualDirection(center) {
    const x = this.mirrorX ? 1-center.x : center.x;
    const origin = this.mirrorX ? 1-this.startCenter.x : this.startCenter.x;
    const dx = x-origin;
    return Math.abs(dx) >= .025 ? Math.sign(dx) : (x < .5 ? -1 : 1);
  }
  analyze({hands, timestampMs, fps} = {}) {
    if (!Number.isFinite(timestampMs)) return this.reject('invalid-timestamp');
    if (this.lastFrameAt!==null && timestampMs<=this.lastFrameAt) return this.reject('tracking-gap');
    this.lastFrameAt=timestampMs;
    // Two hands can belong to separate people, and the API has no identity guarantee.
    if (!Array.isArray(hands) || hands.length !== 1) {
      if(Array.isArray(hands) && hands.length>1) this.ambiguityRecovery={anchor:null,lastAt:null};
      return this.reject(hands?.length > 1 ? 'ambiguous-hands' : 'hand-not-visible');
    }
    const geom = handGeometry(hands[0]);
    if (!geom) {
      const rejected=this.reject('hand-partly-hidden');
      if(inspectHandFraming(hands).hint==='too-small') rejected.framingHint='too-small';
      return rejected;
    }
    if (Number.isFinite(fps) && fps < 7) return this.reject('low-tracking-fps');
    if (this.ambiguityRecovery) {
      const recovery=this.ambiguityRecovery, anchor=recovery.anchor;
      // Require a continuous, observed, quiet single-hand interval. Reuse
      // the existing recovery scale tolerance and direction dead zone.
      // No assumption that a second hand is physically absent.
      const stable=anchor && Number.isFinite(fps) && fps>=7 &&
        timestampMs-recovery.lastAt<=MAX_GAP_MS &&
        Math.abs(Math.log(geom.width/anchor.width))<=Math.log(1.085) &&
        Math.abs(Math.log(geom.height/anchor.height))<=Math.log(1.085) &&
        dist(geom.center,anchor.center)<=.025;
      if(!stable){
        recovery.anchor=Number.isFinite(fps)&&fps>=7?{...geom,t:timestampMs}:null;
        recovery.lastAt=timestampMs;
        return this.reject('ambiguous-hands',true);
      }
      recovery.lastAt=timestampMs;
      if(timestampMs-anchor.t<AMBIGUITY_SETTLE_MS)return this.reject('ambiguous-hands',true);
      this.ambiguityRecovery=null;
      // Re-prime on this observation only; no accumulated movement.
    }
    if (!this.prev) {
      this.prev = {...geom,t:timestampMs};
      return {quality:{ok:true,reasons:[]},strike:null,metrics:{relativeScale:1},trackingPrimed:true};
    }
    const dt = timestampMs-this.prev.t;
    if (dt <= 0 || dt > MAX_GAP_MS) return this.reject('tracking-gap');
    this.cadenceMs = .65*this.cadenceMs+.35*dt;
    const ratio = geom.scale/this.prev.scale;
    // Bound relative jumps in log space, increasing allowance only for longer
    // valid intervals. A missing interval is never interpolated.
    const maxLogJump = clamp(Math.log(1.28)+2.0*Math.max(0,dt-33)/1000,Math.log(1.28),.48);
    const shapeDelta = Math.abs(Math.log((geom.width/this.prev.width)/(geom.height/this.prev.height)));
    const centerJump = dist(geom.center,this.prev.center);
    if (Math.abs(Math.log(ratio)) > maxLogJump || shapeDelta > .16 || centerJump > .13)
      return this.reject('hand-shape-or-position-jump');
    // Two stable axes must expand together: sideways waves and palm rotation
    // must not be mistaken for a fist moving toward the lens.
    const widthRise = geom.width/this.prev.width;
    const heightRise = geom.height/this.prev.height;
    const speed = Math.log(ratio)/(dt/1000);
    const rising = speed > .48 && widthRise > 1.009 && heightRise > 1.009;
    const retreating = speed < -.32 && widthRise < .994 && heightRise < .994;
    const previous = this.prev;
    this.prev = {...geom,t:timestampMs};
    let strike = null;
    if (this.phase === 'idle') {
      if (rising && timestampMs-this.lastStrikeAt >= 450) {
        if (this.riseFrames === 0) this.riseBase = previous;
        this.riseFrames++;
        // At sparse cadence, one substantial coherent approach can prime a
        // visual cue. Confirmation still requires TWO observed retreat steps.
        const sparseRise = dt >= 60 && ratio >= 1.23 && widthRise >= 1.15 && heightRise >= 1.15;
        if (this.riseFrames >= 2 || sparseRise) {
          this.phase = 'out';
          this.startScale = this.riseBase.scale;
          this.startCenter = this.riseBase.center;
          this.startedAt = this.riseBase.t;
          this.peakScale = geom.scale;
          this.peakCenter = geom.center;
          this.maxLateral = dist(geom.center,this.startCenter);
          this.retractFrames = 0;
        }
      } else {
        this.riseFrames = 0;
        this.riseBase = null;
      }
    } else if (this.phase === 'out') {
      if (geom.scale > this.peakScale) {
        this.peakScale = geom.scale;
        this.peakCenter = geom.center;
      }
      this.maxLateral = Math.max(this.maxLateral,dist(geom.center,this.startCenter));
      const shapeDrift = Math.abs(Math.log((geom.width/this.riseBase.width)/(geom.height/this.riseBase.height)));
      if (timestampMs-this.startedAt > windowMs(this.cadenceMs) || this.maxLateral > .145 || shapeDrift > .24) {
        this.phase = 'recovery';
      } else if (retreating) {
        this.retractFrames++;
        if (this.retractFrames >= 2) {
          const expansion = this.peakScale/this.startScale;
          const durationMs = timestampMs-this.startedAt;
          const shrink = geom.scale/this.peakScale;
          // A pulse in size, on both axes, then a confirmed reversal.
          if (expansion >= 1.23 && shrink <= .94 && durationMs >= 115 &&
              this.maxLateral <= .145 && timestampMs-this.lastStrikeAt >= 450) {
            // Direction describes the outward trajectory, not the returning hand.
            const direction = this.visualDirection(this.peakCenter);
            strike = {
              t:timestampMs,hand:direction<0?'left':'right',visualDirection:direction,
              // Dimensionless proxy scaled for existing FlameModel, NOT measured speed.
              peakSpeed:clamp(4*Math.log(expansion)/(durationMs/1000),.01,8),
              straightness:clamp(1-this.maxLateral/.30, .78, 1),
              displacement:expansion-1,
              durationMs,
              // Heuristic geometry-quality score, NOT a probability or force.
              confidence:clamp(.42+.28*(expansion-1)+.2*(1-this.maxLateral/.145),.3,.82),
              cue:'apparent-hand-approach',
            };
            this.lastStrikeAt=timestampMs;
          }
          this.phase='recovery';
        }
      } else {
        this.retractFrames=0; // confirmation requires consecutive retreat samples
      }
    } else if (this.phase === 'recovery') {
      if (geom.scale <= this.startScale*1.085) {
        this.phase='idle';
        this.riseFrames=0;
        this.riseBase=null;
      }
    }
    // Early, reversible visual-only cue. It is not a strike or a physical impulse.
    const expansion = this.startScale ? geom.scale/this.startScale : 1;
    const previewMotion = this.phase === 'out' && rising && expansion >= 1.12 &&
      this.maxLateral <= .10 && !strike ? {
        strength:clamp((expansion-1)*1.3,0,.55),
        intervalMs:dt,
        direction:this.visualDirection(geom.center),
      } : null;
    return {quality:{ok:true,reasons:[]},strike,previewMotion,metrics:{
      relativeScale:clamp(geom.scale/Math.max(this.startScale||geom.scale,.0001),0,4),
      gesturePhase:this.phase,
    },trackingPrimed:false};
  }
}
