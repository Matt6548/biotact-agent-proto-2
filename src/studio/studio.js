import { wristMeter } from "../wrist-meter.js";
import "./studio.css";
import { PoseTracker } from "../vision/pose-tracker.js";
import {
  StudioInput,
  StudioPractice,
  historyKey,
  readHistory,
  saveSession,
} from "./practice.js";
import { words } from "./words.js";

const $ = (id) => document.getElementById(id);
const wrist = wristMeter(document.querySelector(".guide"));
const video = document.querySelector("video");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let storage;
try {
  storage = window.localStorage;
} catch {
  /* Private browsing can deny access. */
}
let lang = "ru";
try {
  const saved = storage?.getItem("svecha.studio.language");
  if (Object.hasOwn(words, saved)) lang = saved;
} catch {
  /* Language selection still works in memory. */
}
const queryLang = new URLSearchParams(location.search).get("lang");
if (Object.hasOwn(words, queryLang)) lang = queryLang;
let source = "idle",
  hint = "idle",
  tracker = null,
  generation = 0,
  raf = 0;
let practice = new StudioPractice(),
  position = 0,
  lastFrameAt = 0,
  lastUi = -Infinity;
let renderer = null,
  loading3d = false,
  sceneGeneration = 0,
  sceneHint = "lite";
let numberFormat = new Intl.NumberFormat(lang);
const t = (key) => words[lang][key];

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
function time(ms) {
  const sec = Math.floor(ms / 1000);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function history() {
  const rows = readHistory(storage);
  $("clear").disabled = !rows.length;
  $("history-summary").textContent = rows.length
    ? t("saved") +
      " · " +
      rows.length +
      "   /   " +
      t("validTime") +
      " · " +
      time(rows.reduce((sum, r) => sum + r.seconds * 1000, 0))
    : t("empty");
  const dates = new Intl.DateTimeFormat(lang, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  $("records").replaceChildren(
    ...rows
      .slice()
      .reverse()
      .map((row) => {
        const li = document.createElement("li");
        li.textContent =
          dates.format(row.at) +
          " · " +
          t(row.mode) +
          " · " +
          time(row.seconds * 1000) +
          (row.mode === "free"
            ? ""
            : " · " + t("completed") + " " + row.completed);
        return li;
      }),
  );
}
function view() {
  const camera = source === "camera",
    demo = source === "demo";
  setText($("instructions"), t(practice.mode + "Intro"));
  setText($("source"), t(source === "camera" ? "camera" : sceneHint));
  setText($("scene-state"), t(hint));
  setText($("camera"), t(camera ? "end" : "begin"));
  setText($("demo"), t(demo ? "endDemo" : "tryDemo"));
  $("camera").disabled = demo;
  $("demo").disabled = camera;
  $("demo-control").hidden = !demo;
  $("preview").hidden = !camera;
  for (const radio of document.querySelectorAll("[name=mode]"))
    radio.disabled = source !== "idle";
  const goal = practice.mode !== "free";
  setText(
    $("cue"),
    t(goal ? ["left", "center", "right"][practice.target + 1] : "neutral"),
  );
  setText($("timer"), time(practice.validMs));
  $("task-progress").hidden = !goal;
  $("hold").value = practice.heldMs / practice.goalMs;
  setText(
    $("sets"),
    t("completed") +
      " · " +
      practice.completed +
      "   /   " +
      t("hold") +
      " · " +
      numberFormat.format(practice.goalMs / 1000) +
      " " +
      t("seconds"),
  );
  const q = $("quality");
  q.disabled = loading3d || reduced.matches;
  q.setAttribute("aria-pressed", String(Boolean(renderer)));
  q.setAttribute(
    "aria-label",
    t(reduced.matches ? "fixed" : "quality") + " · " + t(sceneHint),
  );
  q.title = t(sceneHint);
}
function translate() {
  numberFormat = new Intl.NumberFormat(lang);
  document.documentElement.lang = lang;
  document.title = t("brand") + " · " + t("title");
  $("locale").value = lang;
  if (queryLang) {
    for (const link of document.querySelectorAll(".top a[data-original]"))
      link.href = "/?lang=" + lang;
  }
  for (const el of document.querySelectorAll("[data-t]"))
    setText(el, t(el.dataset.t));
  $("hold").setAttribute("aria-label", t("hold"));
  view();
  history();
}
function move(value) {
  if (position === value) return;
  position = value;
  $("sim").style.setProperty("--lean", (position * 29).toFixed(1) + "deg");
  $("marker").style.left = (50 + position * 50).toFixed(1) + "%";
  renderer?.setState({
    tilt: position,
    instability: Math.abs(position) * 0.25,
  });
}
function tick(now) {
  if (source === "demo") {
    const value = Number($("slider").value) / 100;
    move(value);
    practice.update(value, now);
  } else if (
    source === "camera" &&
    lastFrameAt &&
    now - lastFrameAt > 350 &&
    hint !== "stale"
  ) {
    practice.interrupt();
    move(0);
    hint = "stale";
  }
  if (now - lastUi > 100) {
    wrist.draw(now);
    view();
    lastUi = now;
  }
  if (source !== "idle") raf = requestAnimationFrame(tick);
}
function finish(reason = "paused") {
  wrist.clear();
  generation++;
  cancelAnimationFrame(raf);
  tracker?.stop();
  tracker = null;
  if (
    source === "camera" &&
    practice.validMs >= 1000 &&
    !saveSession(storage, practice, source)
  )
    reason = "storage";
  source = "idle";
  hint = reason;
  lastFrameAt = 0;
  $("preview").open = false;
  $("metrics").textContent = "";
  renderer?.setTrackingBudget(false);
  practice.interrupt();
  move(0);
  view();
  history();
}
function begin(kind) {
  practice = new StudioPractice(
    document.querySelector("[name=mode]:checked").value,
  );
  source = kind;
  hint = kind === "camera" ? "starting" : "demo";
  $("slider").value = "0";
  lastUi = -Infinity;
  raf = requestAnimationFrame(tick);
  view();
}

$("camera").onclick = async () => {
  if (source === "camera") {
    finish();
    return;
  }
  if (source !== "idle") return;
  const token = ++generation;
  const input = new StudioInput();
  begin("camera");
  renderer?.setTrackingBudget(true);
  tracker = new PoseTracker({
    video,
    alignFramePacing: true,
    workerInit: renderer ? {} : { delegate: "CPU" },
    onStatus(s) {
      if (token !== generation) return;
      if (s.state === "error" || s.state === "privacy-block") {
        finish("failed");
        return;
      }
      if (["starting", "loading", "ready"].includes(s.state)) {
        hint = s.state;
        view();
      }
    },
    onResult(frame) {
      if (token !== generation) return;
      const now = performance.now();
      lastFrameAt = now;
      const observation =
        now - frame.timestampMs > 350 ? { hint: "stale" } : input.read(frame);
      wrist.update(frame, now, Number.isFinite(observation.position));
      hint = observation.hint;
      practice.update(observation.position, frame.timestampMs);
      move(observation.position ?? 0);
      renderer?.sampleTrackingBudget(frame.fps, now);
      if ($("preview").open) {
        const ms = Math.round(frame.diagnostics.frameToResultMs);
        setText(
          $("metrics"),
          frame.diagnostics.delegate +
            " · " +
            frame.fps +
            " " +
            t("hz") +
            " · " +
            ms +
            " ms",
        );
      }
    },
  });
  try {
    await tracker.start();
  } catch (error) {
    if (token === generation)
      finish(error.name === "NotAllowedError" ? "denied" : "failed");
  }
};
$("demo").onclick = () => {
  if (source === "demo") {
    finish();
    return;
  }
  if (source === "idle") {
    begin("demo");
    $("slider").focus();
  }
};
document.querySelector("fieldset").onchange = (e) => {
  if (source !== "idle") return;
  practice = new StudioPractice(e.target.value);
  view();
};
$("locale").onchange = (e) => {
  lang = e.target.value;
  try {
    storage?.setItem("svecha.studio.language", lang);
  } catch {
    /* In-memory locale. */
  }
  translate();
};
$("clear").onclick = () => {
  $("confirm-clear").hidden = false;
  $("cancel").focus();
};
$("cancel").onclick = () => {
  $("confirm-clear").hidden = true;
  $("clear").focus();
};
$("yes").onclick = () => {
  try {
    storage?.removeItem(historyKey);
  } catch {
    hint = "storage";
  }
  $("confirm-clear").hidden = true;
  history();
  view();
  $("locale").focus();
};
function lightScene(message = "lite") {
  sceneGeneration++;
  loading3d = false;
  const previous = renderer;
  renderer = null;
  previous?.dispose();
  $("webgl").hidden = true;
  $("sim").hidden = false;
  sceneHint = message;
  view();
}
$("quality").onclick = async () => {
  if (renderer) {
    lightScene();
    return;
  }
  if (loading3d || reduced.matches) return;
  const token = ++sceneGeneration;
  loading3d = true;
  sceneHint = "loading3d";
  view();
  try {
    const { CandleRenderer } = await import("../render/candle-renderer.js");
    if (token !== sceneGeneration) return;
    $("webgl").hidden = false;
    renderer = new CandleRenderer($("webgl"), {
      active: true,
      pixelRatio: 1,
      interactive: false,
    });
    renderer.setTrackingBudget(source === "camera");
    renderer.setState({
      tilt: position,
      instability: Math.abs(position) * 0.25,
    });
    renderer.renderer.domElement.addEventListener(
      "webglcontextlost",
      () => {
        if (token === sceneGeneration) lightScene("noGl");
      },
      { once: true },
    );
    $("sim").hidden = true;
    sceneHint = "three";
  } catch {
    if (token === sceneGeneration) lightScene("noGl");
  }
  if (token === sceneGeneration) {
    loading3d = false;
    view();
  }
};
reduced.addEventListener("change", () => {
  if (reduced.matches) lightScene();
  else view();
});
function suspend() {
  if (source !== "idle") finish();
  if (renderer || loading3d) lightScene();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspend();
});
window.addEventListener("pagehide", suspend);
window.addEventListener("pageshow", (event) => {
  if (!event.persisted || queryLang) return;
  try {
    const saved = storage?.getItem("svecha.studio.language");
    if (Object.hasOwn(words, saved)) { lang = saved; translate(); }
  } catch { /* Continue with the in-memory language. */ }
});
window.addEventListener("storage", (e) => {
  if (!e.key || e.key === historyKey) history();
});
translate();
