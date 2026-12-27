import "./air.css";
import {entrance} from "./entrance.js";
import backdrop from "./monsoon.webp";
import { t } from "./words.js";
import { AirFlow, demoFrame, freshMs } from "./flow.js";
import {WristRecovery} from "./recovery.js";
import {HandSignal} from "./signal.js";
import { smallInFrame, wrists } from "./body.js";
import { SweepCoach } from "./sweep.js";
import { Wick } from "./wick.js";
import { lightScene } from "./light.js";
import { PoseTracker } from "../vision/pose-tracker.js";

const $=id=>document.getElementById(id);
const set=(id,message)=>{
  if ($(id).textContent!==String(message)) $(id).textContent=message;
};
const video=document.querySelector("#preview video");
const light=lightScene($("light"));
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const flow=new AirFlow(), candle=new Wick(), signal=new HandSignal();
let lastSignal=-Infinity,weak=false,timing=false,usableHz=null,relitAt=-Infinity;
const recovery=new WristRecovery();
const coach=new SweepCoach();
function advise(key){
  set("input-tip",t(key));
  document.body.toggleAttribute("data-guide",["begin","aim","short","rush"].includes(key));
}
const meter=$("meter").firstElementChild;
let distance=document.querySelector("[name=distance]:checked").value;
let tracker=null, renderer=null, demo=null;
let lastRain=-Infinity;
let gapWarningUntil=0, pointerId=null, lastPointer=-Infinity;
let received=null, lastDraw=-Infinity, lastRead=-Infinity, lastMotion=-Infinity;

// A ring means a fresh, usable wrist, never a score. Use the detector's
// visibility decision and expire at frame time, including inference latency.
const markers=$("wrists");
let firstReply=null, markerDeadline=-Infinity;
function clearMarkers() {
  markerDeadline=-Infinity;
  markers.hidden=true;
  $("hand-side").hidden=true;
  for(const ring of markers.children){
    ring.hidden=true;
    ring.removeAttribute("style");
    ring.removeAttribute("data-supported");
  }
}
function sizeMarkers() {
  if(!tracker || !video.videoWidth || !video.videoHeight)return;
  const scale=Math.min(video.clientWidth/video.videoWidth,video.clientHeight/video.videoHeight);
  markers.style.width=video.videoWidth*scale+"px";
  markers.style.height=video.videoHeight*scale+"px";
}
new ResizeObserver(sizeMarkers).observe(video);
video.addEventListener("resize",sizeMarkers);
function markWrists(frame,points) {
  if(!points?.some(Boolean)) { clearMarkers(); return; }
  markerDeadline=frame.timestampMs+freshMs;
  markers.hidden=false;
  set("hand-side",t(points[0]&&points[1]?"bothHands":points[0]?"left":"right"));
  $("hand-side").hidden=false;
  const width=parseFloat(markers.style.width)||0,height=parseFloat(markers.style.height)||0;
  for(const [side,point] of points.entries()) {
    const ring=markers.children[side];
    ring.hidden=!point;
    if(!point){
      ring.removeAttribute("style");
      ring.removeAttribute("data-supported");
      continue;
    }
    const wrist=frame.landmarks[15+side];
    ring.style.left=100*(1-wrist.x)+"%";
    ring.style.top=100*wrist.y+"%";
    const elbow=frame.landmarks[13+side];
    ring.toggleAttribute("data-supported",point.forearm!=null);
    if(point.forearm==null){
      ring.style.removeProperty("--elbow-x");
      ring.style.removeProperty("--elbow-y");
    }else{
      ring.style.setProperty("--elbow-x",(wrist.x-elbow.x)*width+"px");
      ring.style.setProperty("--elbow-y",(elbow.y-wrist.y)*height+"px");
    }
  }
}

function hint(key) {
  $("hint").hidden=!key;
  set("hint",key?t(key):"");
}

function canRender(){return !document.hidden && !$("cinema").open && $("welcome").hidden && !$("login").open;}
function source() {
  const active=!!tracker;
  document.body.toggleAttribute("data-live",active);
  $("intro").hidden=$("compare").hidden=active;
  $("focus-stop").hidden=!active;
  $("films").hidden=active;
  $("focus-tip").hidden=active;
  $("input-tip").hidden=active;
  if (active) pointerId=null;
  document.body.toggleAttribute("data-demo",!!demo);
  $("signal").hidden=$("preview").hidden=!active;
  set("camera",t(active?"disable":"enable"));
  $("source").hidden=!active&&!demo;
  set("source",active?t("live"):demo?t("demo")+" · "+t(demo.key):t("idle"));
  for(const key of ["slow","fast"]) $(key).setAttribute("aria-pressed",String(demo?.key===key));
  renderer?.setTrackingBudget(active,"minimum");
}

function describe(gust,delay) {
  const number=value=>value.toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
  const ms=n=>Math.round(n)+" "+t("ms");
  const from=tracker?t("live"):demo?t("demo")+" · "+t(demo.key):t("screen");
  set("observation-source",gust?from:t("pending"));
  set("motion-time",gust?ms(gust.duration*1000):"—");
  set("motion-travel",gust?number(gust.travel):"—");
  set("motion-speed",gust?number(gust.travel/gust.duration):"—");
  set("motion-delay",gust?ms(delay):"—");
}

function transmit(now) {
  const gust=flow.latest;
  const delay=candle.send(gust,now,distance);
  if (delay!==undefined && now===flow.peakAt) describe(gust,delay);
  return delay;
}

function reset(keepReading=false) {
  if (!keepReading){describe();advise("begin");}
  coach.cancel();
  demo=null;
  pointerId=null;
  gapWarningUntil=0;
  clearMarkers();
  recovery.reset();
  flow.reset();
  const now=performance.now();
  if(tracker && candle.outAt!==null){
    relitAt=now;
    hint(null);
  }
  candle.reset(now);
  renderer?.reset();
  lastMotion=-Infinity;
  lastDraw=lastRain=-Infinity;
  source();
}

function showSignal(now) {
  // Readiness is not a reply. Start throttling only after a complete window.
  if(signal.start===null || now-signal.start<1000)return;
  const stats=signal.diagnostics(now);
  usableHz=stats?.replies?stats.usable:null;
  timing=!!stats&&stats.delayed>stats.missing&&stats.delayed*2>=stats.replies&&stats.delayed>0;
  lastSignal=now;
  weak=!!stats && stats.replies>0 && stats.usable*2<stats.replies;
  $("signal").toggleAttribute("data-weak",weak);
  const count=n=>stats?.replies?n+" / "+stats.replies:"—";
  if(stats && stats.replies)set("pose-rate",stats.replies);
  set("usable",count(stats?.usable));
  set("usable-hz",usableHz??"—");
  set("late-rate",count(stats?.delayed));
  set("elbow-rate",count(stats?.supported));
  set("left-rate",count(stats?.left));
  set("right-rate",count(stats?.right));
  set("p95",stats?.p95==null?"—":Math.ceil(stats.p95)+" "+t("ms"));
}
function clearSignal(){
  signal.reset();
  weak=timing=false;usableHz=null;
  $("signal").removeAttribute("data-weak");
  for(const id of ["usable","usable-hz","late-rate","elbow-rate","left-rate","right-rate","p95"])set(id,"—");
  lastSignal=-Infinity;
}
function sample(frame,now,aspect) {
  if(!tracker){
    if(candle.outAt===null){
      flow.sample(frame,now,aspect,distance);
      transmit(now);
    }
    return;
  }
  // Keep tracking alive through smoke, but never let a gesture during
  // extinction reach the flame or become the first sample after relight.
  const points=wrists(frame,aspect);
  const fresh=signal.add(frame.timestampMs,now,points);
  if(now-lastSignal>=250)showSignal(now);
  firstReply??=now;
  markWrists(frame,fresh?points:null);
  member?.observe(frame.timestampMs,fresh&&!!points?.some(Boolean));
  if(candle.outAt!==null){
    recovery.reset();
    hint("cooling");
    return;
  }
  // A response in flight at relight still describes the previous candle.
  if(frame.timestampMs<=relitAt)return;
  const status=flow.observe(points,fresh?frame.timestampMs:NaN,now,distance);
  transmit(now);
  if (status==="gap") gapWarningUntil=now+900;
  const fps=frame.diagnostics?.videoFps;
  const slow=(Number.isFinite(fps) && fps>0 && fps<20) ||
    (now-firstReply>=1000 && (frame.fps<20 || (usableHz!==null&&usableHz<20)));
  const advice=recovery.observe(status,frame.timestampMs,points,frame.landmarks);
  if(!fresh||timing)hint("lagging");
  else if (status==="shoulders" && smallInFrame(frame,aspect)) hint("closer");
  else if (status!=="ready") hint(advice);
  else if (now<gapWarningUntil) hint("gap");
  else if (weak) hint("weak");
  else if (slow && !points.some(p=>p?.forearm!=null)) hint("elbow");
  else hint(slow?"sparse":"ready");
}

function stop(reason) {
  const old=tracker;
  member?.finish();
  relitAt=-Infinity;
  tracker=null; // old stream events and asynchronous permission replies are now inert
  coach.reset();
  old?.stop();
  received=firstReply=null;
  lastRead=-Infinity;
  clearSignal();
  $("signal").open=false;
  set("video-rate","—");
  set("pose-rate","—");
  if (focused) focusStage(false);
  hint(reason);
  reset();
}

async function start() {
  if (document.hidden) return;
  const current=new PoseTracker({
    video,compactVideo:true,sourcePacing:true,workerInit:{delegate:"CPU"},
    onStatus({state}) {
      if (tracker!==current) return;
      if (state==="error" || state==="privacy-block") { stop("failed"); return; }
      if (state==="ready") {
        received=performance.now();
        hint("shoulders");
      } else if (state==="starting" || state==="loading") hint(state);
    },
    onResult(frame) {
      if (tracker!==current || document.hidden) return;
      received=frame.receivedAtMs;
      if (received-lastRead>=250) {
        set("video-rate",frame.diagnostics.videoFps??"—");
        if(firstReply===null||received-firstReply<1000)set("pose-rate",frame.fps);
        lastRead=received;
      }
      sample(frame,received,video.videoWidth/video.videoHeight);
    }
  });
  coach.reset();
  tracker=current;
  reset();
  try {
    await current.start();
    if (current===tracker) current.stream?.getVideoTracks()[0]?.addEventListener("ended",()=>{
      if (tracker===current) stop("failed");
    },{once:true});
  } catch (e) {
    if (current===tracker) stop(e.name==="NotAllowedError"?"denied":"failed");
  }
}

let member;
const portable=import.meta.env.MODE==="portable";
if (!portable) $("camera").onclick=()=>tracker?stop():start();
$("relight").onclick=()=>reset();
$("range").onchange=e=>{
  coach.reset();
  // In-flight frames belong to the previous virtual distance.
  if(tracker)relitAt=performance.now();
  distance=e.target.value;
  reset();
};
for(const key of ["slow","fast"]) $(key).onclick=()=>{
  if (tracker) return;
  reset();
  hint(null);
  demo={key,index:0,steps:key==="slow"?10:4,start:performance.now()+160};
  source();
};

const stage=document.querySelector(".stage");
let focused=false;
function focusStage(on) {
  focused=on;
  document.body.toggleAttribute("data-focus",on);
  $("focus").setAttribute("aria-pressed",String(on));
  set("focus",t(on?"back":"focus"));
  if (!on) $("focus").focus({preventScroll:true});
}
$("focus").onclick=()=>focusStage(!focused);
$("focus-stop").onclick=()=>stop();
document.addEventListener("keydown",e=>{
  if (e.key==="Escape" && focused) focusStage(false);
});

// Ignore taps and separate drags. Controls and the camera never feed gestures.
function movePointer(e) {
  if (e.pointerId!==pointerId || tracker || candle.outAt!==null) return;
  const now=performance.now();
  if(now-lastPointer<16)return;
  const r=stage.getBoundingClientRect();
  const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(lastPointer===-Infinity)coach.begin(x,y,now);
  else coach.move(x,y);
  lastPointer=now;
  flow.pointer(x,y,now,distance);
  const delay=transmit(now);
  if(delay!==undefined)coach.sent(now+delay);
}
stage.addEventListener("pointerdown",e=>{
  if (tracker || !e.isPrimary || e.button!==0 || e.target.closest("button,a") || candle.outAt!==null) return;
  if (demo)reset();
  // An unfinished puff belongs to the previous drag, never to a new tap.
  if(candle.pending.length){advise("wait");return;}
  if(pointerId!==null)return;
  hint(null);
  document.body.removeAttribute("data-guide");
  pointerId=e.pointerId;
  stage.setPointerCapture(pointerId);
  lastPointer=-Infinity;
  describe();
  flow.reset();
  movePointer(e);
});
stage.addEventListener("pointermove",movePointer);
stage.addEventListener("pointerup",e=>{
  if(e.pointerId!==pointerId)return;
  movePointer(e);
  pointerId=null;
  coach.end(performance.now());
});
function abortPointer(e){
  if(e.pointerId!==pointerId)return;
  pointerId=null;
  coach.cancel();
  advise("begin");
}
stage.addEventListener("pointercancel",abortPointer);
stage.addEventListener("lostpointercapture",abortPointer);

let rain=null, loading=false;
function showRain(on) {
  $("monsoon").hidden=!on;
  $("rain").setAttribute("aria-pressed",String(on));
  $("light").hidden=on||!!renderer;
  lastDraw=-Infinity;
}
function lightMode() {
  showRain(false);
  renderer?.dispose();
  renderer=null;
  $("webgl").replaceChildren();
  $("webgl").hidden=true;
  $("light").hidden=false;
  $("scene").setAttribute("aria-pressed","false");
  if (!$("scene").disabled) set("scene","3D");
  lastDraw=-Infinity;
}
function noWebGL() {
  lightMode();
  $("scene").disabled=true;
  set("scene",t("no3d"));
}
$("webgl").addEventListener("webglcontextlost",noWebGL,true);
$("rain").onclick=async()=>{
  if(loading)return;
  if(!$("monsoon").hidden){showRain(false);return;}
  loading=true;
  $("rain").setAttribute("aria-busy","true");
  try {
    if(!rain){
      const {rainScene}=await import("./rain.js");
      rain=await rainScene($("monsoon"),backdrop);
    }
    if(renderer)lightMode();
    showRain(true);
  } catch {
    set("rain",t("noRain"));
    $("rain").disabled=true;
  } finally {
    $("rain").removeAttribute("aria-busy");
    loading=false;
  }
};
const params=new URLSearchParams(location.search);
if(params.get("scene")==="rain"||document.body.hasAttribute("data-rain"))$("rain").click();
if (!portable) $("scene").onclick=async()=>{
  if (loading)return;
  if (renderer) { lightMode(); return; }
  loading=true;
  $("scene").disabled=true;
  try {
    const {CandleRenderer}=await import("../render/candle-renderer.js");
    showRain(false);
    $("webgl").hidden=false;
    renderer=new CandleRenderer($("webgl"),{pixelRatio:1.25,active:canRender()});
    renderer.setTrackingBudget(!!tracker,"minimum");
    $("light").hidden=true;
    $("scene").disabled=false;
    $("scene").setAttribute("aria-pressed","true");
    set("scene",t("light"));
    lastDraw=-Infinity;
  } catch {noWebGL();}
  finally {loading=false;}
};

function tick() {
  requestAnimationFrame(tick);
  const now=performance.now();
  if (!markers.hidden && now>markerDeadline) clearMarkers();
  if (document.hidden || $("cinema").open || !$("welcome").hidden || $("login").open || now-lastDraw<32) return;
  lastDraw=now;
  if(tracker && firstReply!==null && now-lastSignal>=250)showSignal(now);
  if (tracker && received!==null && now-received>1000) {
    clearSignal();
    recovery.reset();
    flow.reset();
    describe();
    hint("stalled");
    set("video-rate","—");
    set("pose-rate",0);
    received=firstReply=null;
  }
  if (demo) {
    // Ten distinct synthetic observations per second. Identical path in both demos.
    while (demo.index<=demo.steps && demo.start+100*demo.index<=now && candle.outAt===null) {
      const time=demo.start+100*demo.index;
      sample(demoFrame(demo.index++,demo.steps,time),time,16/9);
    }
    if (now-demo.start>demo.steps*100+1550) {
      if(candle.outAt===null)advise(distance==="far"?"distant":"demoLean");
      demo=null;source();
    }
  }
  if (candle.outAt!==null && now-candle.outAt>=3000) reset(true);
  const state=candle.draw(now);
  if(coach.attempt){
    const advice=coach.read(state,candle.pending.length,distance,now);
    if(advice)advise(advice);
  }
  if (state.flow>.02) lastMotion=now;
  const age=state.extinguished?(now-candle.outAt)/1000:0;
  if (renderer) renderer.setState(state);
  else if(rain && !$("monsoon").hidden){
    // Idle rain redraws less often during tracking. Keep the live wick at full cadence.
    if(!tracker||state.extinguished||state.trail||state.ignition<1||state.flow>.01||
        Math.abs(state.tilt)>.01||now-lastMotion<500||now-lastRain>=96){
      rain.draw(state,now/1000,age,!!tracker,reduced.matches);
      lastRain=now;
    }
  }
  else light.draw(state,reduced.matches?0:now/1000,age);
  // The last flare and smoke belong to the extinguished state, even while fading.
  const effect=state.extinguished?"out":Math.abs(state.tilt)>.05 || now-lastMotion<300?"sway":"still";
  if ($("effect").dataset.state!==effect) {
    $("effect").dataset.state=effect;
    set("effect",t(effect));
    $("relight").hidden=!state.extinguished;
    if(state.extinguished && demo)advise("demoOut");
    document.body.toggleAttribute("data-extinguished",state.extinguished);
  }
  meter.style.transform="scaleX("+state.flow.toFixed(3)+")";
  set("peak",Math.round(flow.peak*100));
}
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) stop();
  renderer?.setActive(canRender());
});
window.addEventListener("pagehide",()=>{stop();renderer?.setActive(false);});
window.addEventListener("pageshow",()=>renderer?.setActive(canRender()));
reset();
tick();

// A separate player with no access to camera frames, scores or the wick.
const screen=$("cinema"),clip=$("take");
function playTake(slow) {
  clip.controls=true;
  clip.currentTime=slow?3.04:0;
  clip.playbackRate=slow ? .5 : 1;
  clip.muted=slow;
  clip.play().catch(error=>{
    if(error.name!=="AbortError")$("film-error").hidden=false;
  });
}
function cinema(auto) {
  if(tracker||screen.open)return;
  if(demo || coach.attempt || candle.pending.length)reset();
  renderer?.setActive(false);
  screen.showModal();
  if(!clip.hasAttribute("src")){
    clip.poster=clip.dataset.poster;
    clip.src=clip.dataset.src;
  }
  if(auto&&!reduced.matches)playTake(false);
}
$("film").onclick=()=>cinema(true);
$("full").onclick=()=>playTake(false);
$("half").onclick=()=>playTake(true);
$("return").onclick=()=>{
  screen.close();
  if($("monsoon").hidden)$("rain").click();
  stage.scrollIntoView({block:"center"});
};
clip.addEventListener("click",()=>{if(!clip.controls)playTake(false);});
clip.addEventListener("error",()=>{$("film-error").hidden=false;});
screen.addEventListener("close",()=>{
  clip.pause();
  renderer?.setActive(canRender());
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)clip.pause();});
window.addEventListener("pagehide",()=>clip.pause());
if(params.get("film")==="1"||document.body.hasAttribute("data-rain"))cinema(false);
if(!portable)member=entrance({start,stop,activate(on){renderer?.setActive(on&&canRender());}});
