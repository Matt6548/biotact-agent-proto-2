import "./air.css";
import { t } from "./words.js";
import { AirFlow, demoFrame } from "./flow.js";
import { Wick } from "./wick.js";
import { lightScene } from "./light.js";
import { PoseTracker } from "../vision/pose-tracker.js";

const $=id=>document.getElementById(id);
const set=(id,message)=>{
  if ($(id).textContent!==String(message)) $(id).textContent=message;
};
const video=document.querySelector("video");
const light=lightScene($("light"));
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const flow=new AirFlow(), candle=new Wick();
const meter=$("meter").firstElementChild;
let distance=document.querySelector("[name=distance]:checked").value;
let tracker=null, renderer=null, demo=null;
let gapWarningUntil=0, pointerId=null, lastPointer=-Infinity;
let received=null, lastDraw=-Infinity, lastRead=-Infinity, lastMotion=-Infinity;

function hint(key) {
  $("hint").hidden=!key;
  set("hint",key?t(key):"");
}

function source() {
  const active=!!tracker;
  document.body.toggleAttribute("data-live",active);
  $("intro").hidden=$("compare").hidden=active;
  $("focus-stop").hidden=!active;
  $("legend-link").hidden=active;
  $("focus-tip").hidden=active;
  $("input-tip").hidden=active;
  if (active) pointerId=null;
  $("preview").hidden=!active;
  set("camera",t(active?"disable":"enable"));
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
}

function reset(keepReading=false) {
  if (!keepReading) describe();
  demo=null;
  pointerId=null;
  gapWarningUntil=0;
  flow.reset();
  candle.reset(performance.now());
  renderer?.reset();
  lastMotion=-Infinity;
  lastDraw=-Infinity;
  source();
}

function sample(frame,now,aspect) {
  if (candle.outAt!==null) return;
  const status=flow.sample(frame,now,aspect,distance);
  transmit(now);
  if (tracker) {
    if (status==="gap") gapWarningUntil=now+900;
    const fps=frame.diagnostics?.videoFps;
    const slow=Number.isFinite(fps) && fps<20;
    if (status!=="ready") hint(status);
    else if (now<gapWarningUntil) hint("gap");
    else hint(slow?"sparse":"ready");
  }
}

function stop(reason) {
  const old=tracker;
  tracker=null; // old stream events and asynchronous permission replies are now inert
  old?.stop();
  received=null;
  lastRead=-Infinity;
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
        set("pose-rate",frame.fps);
        lastRead=received;
      }
      sample(frame,received,video.videoWidth/video.videoHeight);
    }
  });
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

const portable=import.meta.env.MODE==="portable";
if (!portable) $("camera").onclick=()=>tracker?stop():start();
$("relight").onclick=()=>reset();
$("range").onchange=e=>{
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
  if (now-lastPointer<16) return;
  lastPointer=now;
  const r=stage.getBoundingClientRect();
  flow.pointer((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,now,distance);
  transmit(now);
}
stage.addEventListener("pointerdown",e=>{
  if (tracker || !e.isPrimary || e.button!==0 || e.target.closest("button,a") || candle.outAt!==null) return;
  if (demo) reset();
  pointerId=e.pointerId;
  stage.setPointerCapture(pointerId);
  lastPointer=-Infinity;
  describe();
  flow.reset();
  movePointer(e);
});
stage.addEventListener("pointermove",movePointer);
stage.addEventListener("lostpointercapture",e=>{if (pointerId===e.pointerId) pointerId=null;});

function lightMode() {
  renderer?.dispose();
  renderer=null;
  $("webgl").replaceChildren();
  $("webgl").hidden=true;
  $("light").hidden=false;
  $("scene").setAttribute("aria-pressed","false");
  set("scene","3D");
  lastDraw=-Infinity;
}
function noWebGL() {
  lightMode();
  $("scene").disabled=true;
  set("scene",t("no3d"));
}
$("webgl").addEventListener("webglcontextlost",noWebGL,true);
if (!portable) $("scene").onclick=async()=>{
  if (renderer) { lightMode(); return; }
  $("scene").disabled=true;
  try {
    const {CandleRenderer}=await import("../render/candle-renderer.js");
    $("webgl").hidden=false;
    renderer=new CandleRenderer($("webgl"),{pixelRatio:1.25,active:!document.hidden});
    renderer.setTrackingBudget(!!tracker,"minimum");
    $("light").hidden=true;
    $("scene").disabled=false;
    $("scene").setAttribute("aria-pressed","true");
    set("scene",t("light"));
    lastDraw=-Infinity;
  } catch {noWebGL();}
};

function tick() {
  requestAnimationFrame(tick);
  const now=performance.now();
  if (document.hidden || now-lastDraw<32) return;
  lastDraw=now;
  if (tracker && received!==null && now-received>1000) {
    flow.reset();
    describe();
    hint("stalled");
    set("video-rate","—");
    set("pose-rate",0);
    received=null;
  }
  if (demo) {
    // Ten distinct synthetic observations per second. Identical path in both demos.
    while (demo.index<=demo.steps && demo.start+100*demo.index<=now && candle.outAt===null) {
      const time=demo.start+100*demo.index;
      sample(demoFrame(demo.index++,demo.steps,time),time,16/9);
    }
    if (now-demo.start>demo.steps*100+1550) {demo=null;source();}
  }
  if (candle.outAt!==null && now-candle.outAt>=3000) reset(true);
  const state=candle.draw(now);
  if (state.flow>.02) lastMotion=now;
  const age=state.extinguished?(now-candle.outAt)/1000:0;
  if (renderer) renderer.setState(state);
  else light.draw(state,reduced.matches?0:now/1000,age);
  const effect=state.extinguished?"out":Math.abs(state.tilt)>.05 || now-lastMotion<300?"sway":"still";
  if ($("effect").dataset.state!==effect) {
    $("effect").dataset.state=effect;
    set("effect",t(effect));
    document.body.toggleAttribute("data-extinguished",state.extinguished);
  }
  meter.style.transform="scaleX("+state.flow.toFixed(3)+")";
  set("peak",Math.round(flow.peak*100));
}
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) stop();
  renderer?.setActive(!document.hidden);
});
window.addEventListener("pagehide",()=>{stop();renderer?.setActive(false);});
window.addEventListener("pageshow",()=>renderer?.setActive(!document.hidden));
reset();
tick();
