import { wristMeter } from "./wrist-meter.js";
import "./style.css";
import "./original.css";
import { connectResponses, summaryHint } from "./response-guide.js";
import { ArmHint, OriginalProgress, originalHint } from "./features/original-progress.js";
import { clock, connectJournal } from "./original-journal.js";
import { originalLanguage, localize, translateMarkup } from "./original-language.js";
import { buildCoachFeedback } from "./core/coach.js";
import { buildRoundInsight } from "./core/round-insight.js";
import { TrainingSessionReview } from "./core/session-review.js";
import { buildFieldTestPack } from "./core/field-test-pack.js";
import { TrainingProgression } from "./core/progression.js";
import { TrainingRound } from "./core/round.js";
import { StableReadiness, ValidDurationGate } from "./core/readiness.js";
import { DeviceDiagnostics } from "./core/device-diagnostics.js";
import { buildLocalPlayerProfile, hasCompletedBriefing, normalizePlayerName } from "./core/player-profile.js";
import { storyForLevel } from "./core/story.js";
import { normalizeStrikeIntensity } from "./core/intensity.js";
import { MotionTraceRecorder, replayMotionTrace, validateMotionTrace } from "./core/motion-trace.js";
import { CandleTrainingSession } from "./features/candle-training.js";
import { LiveTrainingAnalyzer } from "./features/live-training.js";
import { FreePracticeCameraController } from "./features/free-practice.js";
import { createHandForwardPractice } from "./vision/hand-practice.js";
import { handFramingMessage } from "./features/hand-framing-message.js";

// Explicit build-time test gate; URL parameters cannot activate Hand mode.
const handFieldMode=import.meta.env.VITE_CANDLE_HAND_FIELD==="1";
import { FallbackCandleTarget } from "./render/lightweight-target.js";
import { originalWorkerOptions } from "./vision/original-delegate.js";
import { PoseTracker } from "./vision/pose-tracker.js";

const session=new CandleTrainingSession();
const analyzer=new LiveTrainingAnalyzer();
const progression=new TrainingProgression();
// The round aggregator remains as a lightweight event counter for legacy
// diagnostics. Its limit is intentionally unreachable: practice never ends.
const round=new TrainingRound({attemptLimit:Number.POSITIVE_INFINITY});
const trainingSessionReview=new TrainingSessionReview();
const traceRecorder=new MotionTraceRecorder({maxFrames:900});
const poseReadiness=new StableReadiness({requiredConsecutive:6});
const calibrationClock=new ValidDurationGate({requiredMs:5000,maxStepMs:100});
const deviceDiagnostics=new DeviceDiagnostics({maxSamples:300,minSamples:10,minWindowMs:1500});
const root=document.querySelector("#app");
const HISTORY_KEY="martial-training-lab.attempts.v1";
const PLAYER_PROFILE_KEY="martial-training-lab.player.v1";

root.innerHTML=`
<section class="mission-gate" id="mission-gate" role="dialog" aria-modal="true" aria-labelledby="briefing-title" hidden>
  <div class="briefing-shell">
    <h1 id="briefing-title">Candle Strike</h1>
    <p class="briefing-meta">Required once before your first session.</p>
    <p class="briefing-lede">A camera-based movement training game. The system estimates visible body motion and compares you with your own calibration — it does not measure real punch force.</p>

    <div class="briefing-story">
      <span>Chapter 1 · Flame Discipline</span>
      <strong>Your first task: move the virtual flame with a clean, repeatable strike line.</strong>
      <p>The flame is a training target, not a claim about hidden energy. No real candle is needed.</p>
    </div>

    <ol class="briefing-steps">
      <li><b>Frame</b><span>Keep shoulders, elbows, wrists and hips visible.</span></li>
      <li><b>Calibrate</b><span>Use 3–5 comfortable straight punches, not maximum effort.</span></li>
      <li><b>Train</b><span>Complete five-strike rounds and unlock harder virtual targets.</span></li>
    </ol>

    <label class="player-name-field">
      <span>Player name</span>
      <input id="player-name-input" type="text" inputmode="text" autocomplete="nickname" minlength="3" maxlength="20" placeholder="3–20 characters" />
      <small>Saved only in this browser for now. This is not yet an online account.</small>
    </label>

    <label class="safety-ack">
      <input id="safety-ack" type="checkbox" />
      <span>I have clear space to move and I will not punch near a real flame, glass, people or fragile objects.</span>
    </label>

    <p class="briefing-error" id="briefing-error" aria-live="polite"></p>
    <button id="enter-training" type="button" disabled>Enter training</button>
    <p class="briefing-privacy">Camera processing stays local in the current build. Motion traces are exported only when you explicitly choose to export them.</p>
  </div>
</section>

<main class="lab">
  <header class="hero">
    <nav class="mode-nav" aria-label="Режим тренировки"><b aria-current="page"><i aria-hidden="true"></i>Свеча</b><a href="/v4/">Студия движения</a><span class="privacy-label">Камера работает локально</span><select id="original-language" aria-label="Язык"><option value="ru">RU</option><option value="uz">UZ</option><option value="en">EN</option></select></nav>

  </header>

  <section class="mission-strip" aria-label="Current story mission">
    <span id="chapter-label">Chapter 1 · Flame Discipline</span>
    <strong id="chapter-mission">Deflect the flame</strong>
    <p id="chapter-brief">Learn to move the virtual flame with a clean, repeatable line. Raw speed alone is not the goal.</p>
  </section>

  <details class="player-layer">
    <summary>Player profile & optional ranking</summary>
    <section class="player-rank-strip" aria-label="Player and ranking status">
      <div><span>Player</span><strong id="player-display">Local player</strong></div>
      <div><span>Personal best</span><strong id="personal-best">—</strong></div>
      <div><span>Global rank</span><strong>Locked</strong><small>Optional. Requires a verified online account and server-validated results.</small></div>
    </section>
  </details>

  <section class="arena-status" aria-label="Упражнение">
    <div class="intro">
      <div class="intro-title"><h1>Игра со свечой</h1>
        <button id="guide-toggle" type="button" aria-expanded="true" aria-controls="gesture-guide">Пропустить</button>
      </div>
      <div role="status" id="practice-summary" hidden></div>
      <div id="gesture-guide">
        <svg viewBox="0 0 80 42" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="32" cy="9" r="7"/>
          <path d="M15 38V29Q15 20 24 20H40L48 24M23 29V38M40 37L50 33"/>
          <circle cx="57" cy="27" r="9"/><circle cx="57" cy="27" r="14" opacity=".5" stroke-dasharray="3 4"/>
        </svg>
        <p>Встань лицом к камере. Покажи руки и корпус до бёдер. Выведи руку вперёд от плеча и плавно верни.</p>
      </div>
    </div>

    <div class="legacy-counter" hidden><span>Goal</span><strong id="arena-goal">Deflect the flame</strong></div>
    <div class="legacy-counter" hidden><span>Round</span><strong id="round-count">0</strong></div>
    <div class="legacy-counter" hidden><span>Target hits</span><strong id="round-success">0</strong></div>
    <div class="practice-message">
      <strong id="practice-status" role="status" aria-live="polite">Готово к началу</strong>
      <div class="action-pair">
        <button id="primary-action" type="button" aria-describedby="practice-status local-only">Начать упражнение</button>
        <button id="try-demo" type="button">Демо без камеры</button>
        <button id="stop-camera" type="button" disabled hidden>Завершить</button>
      </div>
      <small id="local-only">Видео обрабатывается только на этом устройстве</small>
    </div>
  </section>

  <section class="live-grid">
    <article class="target-card">
      <div class="target-head">
        <div class="target-actions"><button class="text-button" id="display-mode" type="button" aria-pressed="false">Лёгкая сцена</button><button class="text-button" id="inspect-camera" type="button">Настроить камеру</button><button class="text-button" id="reset" type="button">Зажечь снова</button></div></div>
      <div class="scene" aria-label="Виртуальная свеча"><div id="target-canvas" class="target-canvas"></div><button type="button" id="three-responses" aria-pressed="false">Три отклика<i></i><i></i><i></i><small></small></button>
      <div id="confirmation" role="status"></div>
      <span id="demo-label" hidden>Демо</span>
      <div id="hit-feedback" class="hit-feedback" aria-live="polite"></div><div class="target-overlay"><span id="flame-state" aria-live="polite">Пламя спокойно</span><small id="orbit-tip">Повернуть · приблизить</small></div></div>
      <div class="flame-demo"><span>Демо без камеры</span><button type="button" id="demo-tilt">Колебание</button><button type="button" id="demo-out">Угасание</button></div>
      <div class="practice-monitor" hidden>
        <span><b id="live-time">0:00</b> <small>Зачтено</small></span>
        <span><b id="live-count">0</b> <small>Движения</small></span>
        <span><b id="video-rate">—</b> <small>Видео · к/с</small></span>
        <span><b id="live-rate">—</b> <small>Pose · Гц</small></span>
      </div>
      <details class="practice-stats"><summary>Подробнее о движении</summary>
      <div class="strike-result" aria-live="polite"><div><span>Условный отклик</span><strong id="score">—</strong></div><div><span>Последнее движение</span><strong id="last-strike">Ожидание</strong></div></div>
      <div class="coach-panel" aria-live="polite">
        <div class="level-line" hidden><span>Training level</span><strong id="level">1 · Deflect</strong><span id="level-progress">0/3</span></div>
        <p id="coach-outcome">Начни упражнение, когда будешь готов.</p><ul id="coach-cues"></ul>
      </div>
      </details>
    </article>
    <article class="camera-card" id="camera-card" data-camera="off">
      <div class="camera-head"><h2>Настройка движения</h2><span class="status-pill" id="camera-status" data-state="idle">Камера выключена</span><button class="text-button back-to-candle" id="back-to-candle" type="button">К свече ↑</button></div>
      <div class="camera-stage" id="camera-stage">
        <video id="camera" playsinline muted></video><canvas id="pose-overlay"></canvas>
        <div class="frame-guide" aria-hidden="true"><span>${handFieldMode?"Держи одну кисть в кадре":"Держи плечи и корпус в кадре"}</span></div>
        <div id="mini-target-canvas" class="mini-target" aria-hidden="true"></div>
        <div class="camera-empty" id="camera-empty"><i class="framing-icon" aria-hidden="true"></i><strong>Камера пока выключена</strong><span>Включается только по твоему выбору.</span></div>
      </div>
      <div class="setup-line"><div><span>Положение</span><strong id="setup-state">Камера не запущена</strong></div></div>
      <label class="auto-choice"><input type="checkbox" id="auto-budget"><span>Снижать детализацию 3D при работе камеры</span></label>
      <details class="tracking-details"><summary>Технические данные</summary><div class="metric-strip"><div><span>Графика</span><strong id="graphics-grade">—</strong></div><div><span>Сигнал</span><strong id="quality">—</strong></div><div><span>Pose · Гц</span><strong id="fps">—</strong></div><div><span>Модель</span><strong id="model-backend">—</strong></div><div><span>Расчёт</span><strong id="inference-ms">—</strong></div><div><span>Пропуски/с</span><strong id="busy-skips">—</strong></div><div><span>Левое запястье</span><strong id="left-speed">—</strong></div><div><span>Правое запястье</span><strong id="right-speed">—</strong></div></div><div class="device-readiness-line"><span>Готовность устройства</span><strong id="device-readiness">Собираем данные…</strong><small>Оценка по частоте ответов и времени расчёта.</small></div></details>
      <p class="camera-note"><span class="mobile-privacy">Камера работает локально</span>Освободи место вокруг себя. Не используй настоящую свечу. Оценка движения не измеряет силу удара.</p>
      <details id="journal">
        <summary>Моя практика</summary>
        <div class="journal-totals">
          <div><b id="session-count">0</b><span>Занятия</span></div>
          <div><b id="all-time">0:00</b><span>Зачтено</span></div>
          <div><b id="all-movements">0</b><span>Движения</span></div>
        </div>
        <p id="storage-notice" role="status"></p>
        <ol id="sessions"></ol>
        <button id="clear-sessions" type="button" class="text-button">Удалить занятия</button>
      </details>
    </article>
  </section>

  <section class="round-summary" id="round-summary" hidden>
    <div><span>Round complete</span><strong id="summary-score">—</strong><small>average score</small></div>
    <div><span>Target hits</span><strong id="summary-success">—</strong><small>needed 3 of 5</small></div>
    <div><span>Best intensity</span><strong id="summary-speed">—</strong><small>normalized reference</small></div>
    <div><span>Best line</span><strong id="summary-line">—</strong><small>trajectory straightness</small></div>
  </section>

  <section class="round-insight" id="round-insight" hidden aria-live="polite">
    <div class="round-insight-score">
      <span>Repeatability</span>
      <strong id="summary-consistency">—</strong>
      <small id="summary-consistency-detail">Engineering training index, not a biomechanical measurement.</small>
    </div>
    <div class="round-insight-drill">
      <span>Next candle drill</span>
      <strong id="summary-drill">—</strong>
      <p id="summary-drill-cue">Complete a five-strike round first.</p>
    </div>
  </section>

  <section class="session-review" id="session-review" hidden aria-live="polite">
    <div><span>Session rounds</span><strong id="session-rounds">0</strong><small id="session-hits">0 target hits</small></div>
    <div><span>Average score</span><strong id="session-score">—</strong><small>across completed rounds</small></div>
    <div><span>Avg repeatability</span><strong id="session-repeatability">—</strong><small>engineering training index</small></div>
    <div class="session-focus"><span>Session focus</span><strong id="session-focus">Repeatability</strong><small id="session-focus-cue">Build a repeatable pattern before increasing difficulty.</small></div>
  </section>

  <details class="advanced-panel"><summary>История и технические настройки</summary>
  <details class="history-card"><summary>Последние движения <span id="history-count">0</span></summary><div class="history-head"><span>Данные остаются в браузере</span><button class="text-button" id="clear-history" type="button">Очистить</button></div><ol id="history" class="history-list"></ol></details>

  <details class="field-test">
    <summary>Field test data</summary>
    <div class="field-test-body">
      <div>
        <strong>Motion trace</strong>
        <p>Records numeric motion coordinates, timestamps and FPS — no camera image, video or audio. Motion traces can still be sensitive movement data and stay local unless you explicitly export/share them.</p>
      </div>
      <div class="field-test-actions">
        <button id="trace-toggle" class="secondary-button" type="button">Start motion trace</button>
        <button id="trace-export" class="secondary-button" type="button" disabled>Export JSON</button>
        <label class="file-button">Import JSON<input id="trace-import" type="file" accept=".json,application/json" /></label>
        <button id="trace-replay" class="secondary-button" type="button" disabled>Replay analysis</button>
        <button id="trace-clear" class="secondary-button" type="button" disabled>Clear trace</button>
        <button id="device-report-export" class="secondary-button" type="button" disabled>Export device report</button>
        <button id="field-pack-export" class="secondary-button" type="button" disabled>Export field-test pack</button>
      </div>
      <span id="trace-status">No trace recorded.</span>
      <small class="field-pack-note">Field-test pack = the motion trace you explicitly record + aggregate device performance + latest completed candle round. It never adds player name, account, image, video or audio.</small>
    </div>
  </details>

  <details class="simulation"><summary>Engineering simulation controls</summary>
    <div class="demo-actions"><button id="demo-round" class="secondary-button" type="button">Симуляция серии</button><span>Тестовый режим, не реальная тренировка.</span></div>
    <form id="controls" class="controls">
      <label>Strike speed <output id="speed-out">7.0</output><input id="speed" type="range" min="1" max="12" step="0.1" value="7" /></label>
      <label>Alignment <output id="alignment-out">90%</output><input id="alignment" type="range" min="0" max="1" step="0.01" value="0.9" /></label>
      <label>Virtual distance <output id="distance-out">30 cm</output><input id="distance" type="range" min="0.1" max="1" step="0.01" value="0.3" /></label>
      <button type="submit">Simulate strike</button>
    </form>
  </details>
  </details>
</main>`;

const lang = originalLanguage();
const t = (key) => localize(lang, key);
translateMarkup(root, t);
document.documentElement.lang = lang;
document.title = t("Свеча") + " · " + t("Игра со свечой");
const languageSelect = root.querySelector("#original-language");
languageSelect.value = lang;
languageSelect.onchange = () => {
  const next = new URL(location.href);
  try {
    localStorage.setItem("svecha.studio.language", languageSelect.value);
    next.searchParams.delete("lang");
  } catch { next.searchParams.set("lang", languageSelect.value); }
  location.replace(next);
};
if (new URLSearchParams(location.search).has("lang"))
  root.querySelector(".mode-nav a").href = "/v4/?lang=" + lang;
const lab=root.querySelector(".lab");
const finishJournal = connectJournal(root, lang, t);
const budgetChoice = root.querySelector("#auto-budget");
const grade = root.querySelector("#graphics-grade");
const orbitTip = root.querySelector("#orbit-tip");
const videoRate = root.querySelector("#video-rate");
const liveRate = root.querySelector("#live-rate");
const liveTime = root.querySelector("#live-time");
const liveCount = root.querySelector("#live-count");
const monitor = root.querySelector(".practice-monitor");
const wrist = wristMeter(monitor);
const airLink = document.createElement("a");
airLink.id = "air-link";
airLink.hidden = true;
airLink.href = "/air/?lang=" + lang;
airLink.textContent = t("Игра без зачёта · Воздух");
monitor.append(airLink);
let lastImpulseAt = -Infinity;
let responseUntil = -Infinity;
const demoStrip = root.querySelector(".flame-demo");
let progress = new OriginalProgress();
let lastGuidance = "";
const armHint = new ArmHint();
let reachHintUntil = -Infinity;
let lastMonitorUpdate = -Infinity;
try { budgetChoice.checked = localStorage.getItem("svecha.original.budget") === "true"; } catch {}
budgetChoice.onchange = () => {
  try { localStorage.setItem("svecha.original.budget", String(budgetChoice.checked)); } catch {}
  syncRendererMode();
};
const missionGate=root.querySelector("#mission-gate");
const playerNameInput=root.querySelector("#player-name-input");
const safetyAck=root.querySelector("#safety-ack");
const enterTraining=root.querySelector("#enter-training");
const briefingError=root.querySelector("#briefing-error");
const playerDisplay=root.querySelector("#player-display");
const personalBestEl=root.querySelector("#personal-best");
const chapterLabel=root.querySelector("#chapter-label");
const chapterMission=root.querySelector("#chapter-mission");
const chapterBrief=root.querySelector("#chapter-brief");
lab.dataset.live="off";
lab.dataset.trackingMode=handFieldMode?"hand-field":"pose";
const mobileTrainingQuery=window.matchMedia("(max-width: 600px)");
const target = root.querySelector("#target-canvas");
const displayMode = root.querySelector("#display-mode");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
// A direct, one-session diagnostic link. Ordinary starts keep their preferences.
const compactVideo = !handFieldMode && new URLSearchParams(location.search).get("mode") === "eco";
let preferLight = compactVideo || reducedMotion.matches;
try { preferLight ||= localStorage.getItem("svecha.original.lightweight") === "true"; } catch {}
let candleRenderer = new FallbackCandleTarget(target);
let sceneGeneration = 0;
async function switchTarget(lightweight) {
  preferLight = lightweight;
  const generation = ++sceneGeneration;
  if (!candleRenderer) return;
  let createTarget;
  if (!lightweight) {
    try {
      ({ createCandleTarget: createTarget } = await import("./render/candle-target.js"));
    } catch { /* The lightweight target also works if the 3D chunk cannot load. */ }
  }
  if (generation !== sceneGeneration || !candleRenderer) return;
  const previous = candleRenderer.state;
  candleRenderer.dispose();
  candleRenderer = createTarget
    ? createTarget(target, {pixelRatio: mobileTrainingQuery.matches ? 1.4 : 2})
    : new FallbackCandleTarget(target);
  candleRenderer.setState(previous);
  orbitTip.hidden = target.dataset.rendererKind === "fallback";
  budgetChoice.disabled = orbitTip.hidden || handFieldMode;
  displayMode.setAttribute("aria-pressed", String(target.dataset.rendererKind === "fallback"));
  syncRendererMode();
}
displayMode.onclick = () => {
  const light = target.dataset.rendererKind !== "fallback";
  try { localStorage.setItem("svecha.original.lightweight", String(light)); } catch {}
  switchTarget(light);
};
reducedMotion.addEventListener("change", () => switchTarget(reducedMotion.matches));
target.addEventListener("webglcontextlost", (event) => {
  if (target.contains(event.target)) switchTarget(true);
}, true);
let miniCandleRenderer=null;
const miniTargetContainer=root.querySelector("#mini-target-canvas");
const video=root.querySelector("#camera"),overlay=root.querySelector("#pose-overlay"),ctx=overlay.getContext("2d");
const cameraCard=root.querySelector("#camera-card"),cameraEmpty=root.querySelector("#camera-empty");
root.querySelector("#inspect-camera").addEventListener("click",()=>{
  cameraCard.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
});
root.querySelector("#back-to-candle").addEventListener("click",()=>{
  root.querySelector(".scene").scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
});
const stopCamera=root.querySelector("#stop-camera"),cameraStatus=root.querySelector("#camera-status"),setupState=root.querySelector("#setup-state"),primaryAction=root.querySelector("#primary-action");
const qualityEl=root.querySelector("#quality"),fpsEl=root.querySelector("#fps"),modelBackendEl=root.querySelector("#model-backend"),inferenceEl=root.querySelector("#inference-ms"),busySkipsEl=root.querySelector("#busy-skips"),deviceReadinessEl=root.querySelector("#device-readiness"),leftSpeedEl=root.querySelector("#left-speed"),rightSpeedEl=root.querySelector("#right-speed");
const speed=root.querySelector("#speed"),alignment=root.querySelector("#alignment"),distance=root.querySelector("#distance"),flameState=root.querySelector("#flame-state"),score=root.querySelector("#score"),lastStrike=root.querySelector("#last-strike"),historyEl=root.querySelector("#history"),historyCount=root.querySelector("#history-count");
const coachOutcome=root.querySelector("#coach-outcome"),coachCues=root.querySelector("#coach-cues"),levelEl=root.querySelector("#level"),levelProgress=root.querySelector("#level-progress");
const arenaGoal=root.querySelector("#arena-goal"),roundCount=root.querySelector("#round-count"),roundSuccess=root.querySelector("#round-success"),roundSummary=root.querySelector("#round-summary"),roundInsight=root.querySelector("#round-insight"),summaryConsistency=root.querySelector("#summary-consistency"),summaryConsistencyDetail=root.querySelector("#summary-consistency-detail"),summaryDrill=root.querySelector("#summary-drill"),summaryDrillCue=root.querySelector("#summary-drill-cue"),sessionReviewEl=root.querySelector("#session-review"),sessionRoundsEl=root.querySelector("#session-rounds"),sessionHitsEl=root.querySelector("#session-hits"),sessionScoreEl=root.querySelector("#session-score"),sessionRepeatabilityEl=root.querySelector("#session-repeatability"),sessionFocusEl=root.querySelector("#session-focus"),sessionFocusCueEl=root.querySelector("#session-focus-cue"),hitFeedback=root.querySelector("#hit-feedback");
const traceToggle=root.querySelector("#trace-toggle"),traceExport=root.querySelector("#trace-export"),traceImport=root.querySelector("#trace-import"),traceReplay=root.querySelector("#trace-replay"),traceClear=root.querySelector("#trace-clear"),deviceReportExport=root.querySelector("#device-report-export"),fieldPackExport=root.querySelector("#field-pack-export"),traceStatus=root.querySelector("#trace-status");
let importedTrace=null,replayingTrace=false,lastFieldRoundEvidence=null;
let localPlayer=readLocalPlayer();
let relightTimer=null,hitTimer=null,attempts=readHistory(),cameraStarted=false,cameraBusy=false,poseReady=false,calibrated=false,calibrating=false,roundLevel=null,lastRoundOutcome=null,trainingPaused=false;
const demoButtons = root.querySelectorAll(".flame-demo button");
const practiceStatus=root.querySelector("#practice-status");
const responses = connectResponses(root, t);
const tryDemo = root.querySelector("#try-demo");
const demoLabel = root.querySelector("#demo-label");
const guide = root.querySelector("#gesture-guide");
const guideToggle = root.querySelector("#guide-toggle");
guideToggle.onclick = () => {
  guide.hidden = !guide.hidden;
  guideToggle.setAttribute("aria-expanded", String(!guide.hidden));
  guideToggle.textContent = t(guide.hidden ? "Как двигаться" : "Пропустить");
};
let cameraIssue = "";
let lastSummaryReason = "";
let loadingModel = false;
function showCameraIssue(error) {
  // Never propagate browser/worker text (which can include device names or URLs).
  const name = error?.name;
  const message = !navigator.mediaDevices?.getUserMedia
    ? "Камера недоступна в этом браузере. Попробуй демо."
    : ["NotAllowedError","SecurityError"].includes(name) ? "Нет доступа к камере. Проверь разрешение в браузере"
    : ["NotFoundError","OverconstrainedError"].includes(name) ? "Камера не найдена. Подключи камеру."
    : ["NotReadableError","AbortError"].includes(name) ? "Камера занята. Закрой другие приложения с камерой."
    : "Не удалось включить камеру. Попробуй демо.";
  if (!cameraIssue) cameraIssue = t(loadingModel
    ? "Не удалось загрузить распознавание. Обнови страницу." : message);
  loadingModel = false;
  cameraStatus.dataset.state = "error";
  cameraStatus.textContent = setupState.textContent = cameraIssue;
  lastSummaryReason = cameraIssue;
  updatePrimary();
}
const practiceOptions={video,onUpdate:updateFreePracticeLive,onStatus:setCameraStatus};
const freePractice=handFieldMode?createHandForwardPractice({...practiceOptions,delegate:"CPU"}):new FreePracticeCameraController({
  ...practiceOptions,
  trackerFactory: options => new PoseTracker({...options, sourcePacing: true, compactVideo, workerInit: originalWorkerOptions(target)}),
});
if(handFieldMode){
  // Pose trace format does not support hands. Keep only aggregate device report.
  for(const id of ["trace-toggle","trace-export","trace-import","trace-replay","trace-clear","field-pack-export"]){
    const el=root.querySelector("#"+id);
    el.disabled=true;
    (id==="trace-import"?el.closest("label"):el).hidden=true;
  }
  root.querySelector(".field-test-body > div:first-child").hidden=true;
  root.querySelector(".field-pack-note").hidden=true;
  traceStatus.textContent="Тест кисти · только общие показатели устройства, без записи координат.";
  practiceStatus.textContent="Тест кисти · готово к началу";
}
let practiceTickTimer=null;

function stopPracticeTick(){
  clearInterval(practiceTickTimer);
  practiceTickTimer=null;
}
function startPracticeTick(){
  stopPracticeTick();
  let last=performance.now();
  practiceTickTimer=setInterval(()=>{
    if(!cameraStarted||trainingPaused||document.hidden)return;
    const now=performance.now();
    const flame = freePractice.tick((now-last)/1000);
    const sway = wrist.draw(now);
    // Add a small visual response only between confirmed impulses.
    if (sway && !flame.extinguished && now-lastImpulseAt>500) {
      candleRenderer.setState({...flame, tilt:Math.max(-1, Math.min(1, flame.tilt+sway*.32))});
    } else candleRenderer.setState(flame);
    if (!handFieldMode && !flame.extinguished && now-lastImpulseAt>1000) {
      // Keep the caption readable between samples without delaying physical decay.
      if (Math.abs(sway)>.08) responseUntil = now+300;
      const state = t(now<responseUntil ? "Отклик на движение" :
        Math.abs(flame.tilt)>.05 ? "Пламя движется" : "Пламя спокойно");
      if (flameState.textContent !== state) flameState.textContent = state;
    }
    last=now;
    if (!handFieldMode && progress.status(now) === "stalled") {
      lastSummaryReason = t(summaryHint([], "stalled"));
      if (cameraCard.dataset.pose !== "stalled") {
        cameraCard.dataset.pose = "stalled";
        videoRate.textContent = "—";
        liveRate.textContent = "0";
        fpsEl.textContent = "0";
        qualityEl.textContent = "—";
        setupState.textContent = t(originalHint([], "stalled"));
        updatePrimary();
      }
    }
  },50);
}

function syncRendererMode(){
  if (!candleRenderer) return;
  // The candle remains the hero on mobile, even while the camera is on.
  // A second WebGL context would waste battery and hide the full-size target.
  if(miniCandleRenderer){
    miniCandleRenderer.dispose();
    miniCandleRenderer=null;
  }
  const live = cameraStarted && !trainingPaused && !document.hidden;
  if (handFieldMode) candleRenderer.setTrackingBudget?.(live);
  else candleRenderer.setTrackingBudget?.(live && budgetChoice.checked, "minimum");
  grade.textContent = target.dataset.rendererKind === "fallback"
    ? t("Лёгкая сцена") : candleRenderer.trackingBudget?.active
      ? candleRenderer.trackingBudget.tier.name : "3D";
  candleRenderer.setActive(!document.hidden);
  cameraCard.dataset.rendererMode=document.hidden?"paused":"full";
}

mobileTrainingQuery.addEventListener?.("change",syncRendererMode);
document.addEventListener("visibilitychange",syncRendererMode);
const CONNECTIONS=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24]];

function levelGoal(level){return storyForLevel(level.id).mission;}
function readLocalPlayer(){
  try{
    const parsed=JSON.parse(localStorage.getItem(PLAYER_PROFILE_KEY)||"null");
    return parsed?.kind==="local-player-profile"&&typeof parsed?.name==="string"?parsed:null;
  }catch{return null;}
}
function writeLocalPlayer(profile){
  localStorage.setItem(PLAYER_PROFILE_KEY,JSON.stringify(profile));
}
function updateBriefingControls(){
  const name=normalizePlayerName(playerNameInput.value);
  enterTraining.disabled=!(name.ok&&safetyAck.checked);
  briefingError.textContent=playerNameInput.value&& !name.ok?"Use 3–20 letters, numbers, spaces, _ or -.":"";
}
function showBriefing(){
  missionGate.hidden=false;
  lab.inert=true;
  document.body.classList.add("briefing-open");
  requestAnimationFrame(()=>playerNameInput.focus());
}
function hideBriefing({focusTraining=false}={}){
  missionGate.hidden=true;
  lab.inert=false;
  document.body.classList.remove("briefing-open");
  if(focusTraining)primaryAction.focus();
}
if(localPlayer?.name)playerNameInput.value=localPlayer.name;
playerNameInput.addEventListener("input",updateBriefingControls);
safetyAck.addEventListener("change",updateBriefingControls);
updateBriefingControls();

// The archived briefing is not a gate. Safety information stays visible near
// the camera and the privacy details stay available in the advanced panel.
hideBriefing();

enterTraining.addEventListener("click",()=>{
  const now=Date.now();
  const profile=buildLocalPlayerProfile(playerNameInput.value,{
    now,
    previous:localPlayer,
    acceptBriefing:true,
  });
  if(!profile.ok||!safetyAck.checked){
    briefingError.textContent="Enter a valid player name and confirm the safety rule.";
    return;
  }
  localPlayer=profile.value;
  writeLocalPlayer(localPlayer);
  playerDisplay.textContent=localPlayer.name;
  hideBriefing({focusTraining:true});
});
function readHistory() {
  try {
    const rows = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return rows.filter(row => row && (Number.isFinite(row.intensityRatio) || Number.isFinite(row.speed))).slice(0,8);
  } catch { return []; }
}
function writeHistory(){localStorage.setItem(HISTORY_KEY,JSON.stringify(attempts.slice(0,8)));}
function renderHistory(){
  historyCount.textContent=String(attempts.length);
  const best=attempts.reduce((max,attempt)=>Math.max(max,Number(attempt?.score)||0),0);
  personalBestEl.textContent=best>0?String(best):"—";
  historyEl.replaceChildren();
  if (!attempts.length) {
    const empty = document.createElement("li");
    empty.className = "empty-history";
    empty.textContent = t("Нет записанных попыток");
    historyEl.append(empty);
  }
  for (const a of attempts) {
    const item = document.createElement("li");
    const intensity = Number.isFinite(a.intensityRatio) ? a.intensityRatio.toFixed(2) + "× ref" : a.speed.toFixed(1) + " m/s";
    for (const [tag, label] of [["span", a.hand], ["strong", intensity], ["span", a.straightness + "% straight"], ["b", a.score]]) {
      const cell = document.createElement(tag);
      cell.textContent = label;
      item.append(cell);
    }
    historyEl.append(item);
  }
}
function displayedLevel(){
  if(round.complete&&lastRoundOutcome?.completedLevel)return lastRoundOutcome.completedLevel;
  if(round.active&&roundLevel)return roundLevel;
  return progression.current();
}
function updateLevel(){
  const level=displayedLevel();
  const chapter=storyForLevel(level.id);
  arenaGoal.textContent=levelGoal(level);
  chapterLabel.textContent=`Chapter ${chapter.id} · ${chapter.title}`;
  chapterMission.textContent=chapter.mission;
  chapterBrief.textContent=chapter.brief;
  const hits=(round.active||round.complete)?Math.min(round.snapshot().successes,progression.requiredSuccesses):0;
  levelProgress.textContent=`${hits}/${progression.requiredSuccesses}`;
  if(round.complete&&lastRoundOutcome?.levelUp){
    levelEl.textContent=`Next · ${lastRoundOutcome.level.id} · ${lastRoundOutcome.level.name}`;
  }else{
    levelEl.textContent=`${level.id} · ${level.name}`;
  }
}
function updatePrimary(){
  for (const button of demoButtons) button.disabled = cameraBusy || cameraStarted;
  demoStrip.hidden = cameraStarted;
  monitor.hidden = !cameraStarted;
  // The separate confirmation status announces counted movements.
  const announcements = cameraStarted ? "off" : "polite";
  if (flameState.getAttribute("aria-live") !== announcements)
    flameState.setAttribute("aria-live", announcements);
  if (!cameraStarted || trainingPaused) {
    videoRate.textContent = "—";
    airLink.hidden = true;
    wrist.clear();
    lastImpulseAt = responseUntil = -Infinity;
  }
  primaryAction.disabled=cameraBusy;
  stopCamera.disabled = !cameraBusy && !cameraStarted;
  responses.lock(cameraBusy || cameraStarted);
  stopCamera.hidden = stopCamera.disabled;
  tryDemo.hidden = !stopCamera.hidden;
  const label = cameraBusy ? "Включаем камеру…" : cameraIssue || responses.finished ? "Повторить"
    : !cameraStarted ? "Начать упражнение" : trainingPaused ? "Продолжить" : "Пауза";
  const action = t(label);
  if (primaryAction.textContent !== action) primaryAction.textContent = action;
  let status = t("Готово к началу");
  if (cameraBusy) status = t("Включаем камеру…");
  else if (cameraIssue) status = cameraIssue;
  else if (responses.finished) status = t("Упражнение завершено. Можно начать снова.");
  else if (trainingPaused) status = t("Пауза · камера выключена");
  else if (cameraStarted && !poseReady) status = t("Подключаем отслеживание движения");
  else if (cameraStarted && cameraCard.dataset.pose === "stalled") status = t("Нет новых кадров. Перезапусти камеру.");
  else if (cameraStarted && cameraCard.dataset.pose !== "ready")
    status = handFieldMode ? "Покажи одну кисть" : (lastGuidance || t("Поправь положение"));
  else if (cameraStarted && !handFieldMode && cameraCard.dataset.reach === "adjust") status = lastGuidance;
  else if (cameraStarted) status = t("Свободная тренировка");
  if (practiceStatus.hasAttribute("data-warning") !== !!cameraIssue)
    practiceStatus.toggleAttribute("data-warning", !!cameraIssue);
  if (practiceStatus.textContent !== status) practiceStatus.textContent = status;
}
function syncFieldPackButton(){
  const trace=traceRecorder.export();
  const report=deviceDiagnostics.report();
  fieldPackExport.disabled=handFieldMode||traceRecorder.active||trace.frameCount===0||report.status==="insufficient"||!lastFieldRoundEvidence;
}

function renderSessionReview(summary=trainingSessionReview.snapshot()){
  sessionReviewEl.hidden=summary.roundsCompleted===0;
  sessionRoundsEl.textContent=String(summary.roundsCompleted);
  sessionHitsEl.textContent=`${summary.targetHits} target hit${summary.targetHits===1?"":"s"} · ${summary.totalAttempts} strikes`;
  sessionScoreEl.textContent=summary.roundsCompleted?String(summary.averageScore):"—";
  sessionRepeatabilityEl.textContent=Number.isFinite(summary.averageRepeatability)?`${summary.averageRepeatability}/100`:"—";
  sessionFocusEl.textContent=summary.focus.title;
  sessionFocusCueEl.textContent=summary.focus.cue;
}

function updateRound(snapshot=round.snapshot()){
  roundCount.textContent=String(snapshot.attempts);
  roundSuccess.textContent=String(snapshot.successes);
  if(snapshot.complete){
    roundSummary.hidden=false;
    root.querySelector("#summary-score").textContent=String(snapshot.averageScore);
    root.querySelector("#summary-success").textContent=`${snapshot.successes}/${snapshot.attemptLimit}`;
    root.querySelector("#summary-speed").textContent=snapshot.bestIntensityRatio>0?`${snapshot.bestIntensityRatio.toFixed(2)}×`:"—";
    root.querySelector("#summary-line").textContent=`${Math.round(snapshot.bestStraightness*100)}%`;
    const insight=buildRoundInsight(round.attempts);
    roundInsight.hidden=false;
    summaryConsistency.textContent=insight.ready?`${insight.label} · ${insight.repeatabilityIndex}/100`:"Need more strikes";
    summaryConsistencyDetail.textContent=insight.ready
      ?`Median line ${insight.metrics.medianStraightness}% · intensity spread ${insight.metrics.intensitySpread}% · target hits ${insight.metrics.successRate}%`
      :"Engineering training index, not a biomechanical measurement.";
    summaryDrill.textContent=insight.drill.title;
    summaryDrillCue.textContent=insight.drill.cue;
  }
  updateLevel();updatePrimary();
}
if(localPlayer?.name)playerDisplay.textContent=localPlayer.name;
renderHistory();updateLevel();updateRound();renderSessionReview();syncFieldPackButton();updatePrimary();

function saveAttempt(strike,result,level,intensity){
  attempts.unshift({
    hand:strike.hand==="left"?"L":"R",
    speed:strike.peakSpeed,
    intensityRatio:intensity.ratio,
    straightness:Math.round(strike.straightness*100),
    score:result.score.score,
    level:level.id,
    at:Date.now()
  });
  attempts=attempts.slice(0,8);writeHistory();renderHistory();
}
function showCoach(strike,result){
  const feedback=buildCoachFeedback({strike,result});
  coachOutcome.textContent=feedback.outcome;
  coachCues.innerHTML=feedback.cues.map((cue)=>`<li>${cue}</li>`).join("");
}
function flashResult(){
  hitFeedback.textContent=flameState.textContent;
  hitFeedback.classList.remove("show");void hitFeedback.offsetWidth;hitFeedback.classList.add("show");
  clearTimeout(hitTimer);hitTimer=setTimeout(()=>hitFeedback.classList.remove("show"),1100);
}
let demoFrame = 0;
function resetCandleOnly(){
  demoLabel.hidden = true;
  cancelAnimationFrame(demoFrame);
  clearTimeout(relightTimer);
  session.reset();
  candleRenderer.reset();
  miniCandleRenderer?.reset();
  flameState.textContent=t("Пламя спокойно");
}
function scheduleRelight(){clearTimeout(relightTimer);relightTimer=setTimeout(resetCandleOnly,2200);}
function renderFlame(result,strikeLabel){
  const impulse=Math.min(1.35,(result.flame.effectiveStress??.3)*1.25);
  candleRenderer.triggerImpulse(impulse);
  miniCandleRenderer?.triggerImpulse(impulse);
  candleRenderer.setState(result.flame);
  miniCandleRenderer?.setState(result.flame);
  flameState.textContent=result.flame.extinguished?t("Пламя погасло"):result.flame.instability>.65?t("Пламя колеблется"):result.flame.tilt>.3?t("Пламя отклонилось"):t("Пламя движется");
  score.textContent=String(result.score.score);lastStrike.textContent=strikeLabel||result.score.grade;flashResult();
}
function hapticFor(result){
  if(!navigator.vibrate)return;
  navigator.vibrate(result.flame.extinguished?[28,18,36]:18);
}

function drawPose(landmarks){
  if(!landmarks){ctx.clearRect(0,0,overlay.width,overlay.height);return;}
  if(!video.videoWidth||!video.videoHeight)return;
  if(overlay.width!==video.videoWidth||overlay.height!==video.videoHeight){overlay.width=video.videoWidth;overlay.height=video.videoHeight;}
  ctx.clearRect(0,0,overlay.width,overlay.height);ctx.lineWidth=Math.max(2,overlay.width/420);ctx.lineCap="round";ctx.strokeStyle="rgba(241,235,215,.84)";ctx.fillStyle="rgba(255,255,255,.96)";
  for(const[a,b]of CONNECTIONS){const pa=landmarks[a],pb=landmarks[b];if(!pa||!pb||(pa.visibility??0)<.5||(pb.visibility??0)<.5)continue;ctx.beginPath();ctx.moveTo(pa.x*overlay.width,pa.y*overlay.height);ctx.lineTo(pb.x*overlay.width,pb.y*overlay.height);ctx.stroke();}
  for(const index of[11,12,13,14,15,16,23,24]){const p=landmarks[index];if(!p||(p.visibility??0)<.5)continue;ctx.beginPath();ctx.arc(p.x*overlay.width,p.y*overlay.height,Math.max(4,overlay.width/180),0,Math.PI*2);ctx.fill();}
}
function setCameraStatus({state,message,delegate}){
  cameraStatus.dataset.state=state;
  if (state === "privacy-block" || state === "error") {
    poseReady = false;
    cameraIssue = t("Не удалось загрузить распознавание. Обнови страницу.");
    if (cameraStarted && !trainingPaused) showPausedCamera();
    showCameraIssue();
    return;
  }
  cameraStatus.textContent=t(message);
  if(state==="ready"){
    loadingModel = false;
    poseReady=true;
    progress.lastResult = performance.now();
    modelBackendEl.textContent=delegate||"—";
    if(cameraStarted&&!calibrating){
      cameraCard.dataset.pose="missing";
      setupState.textContent=handFieldMode?"Отслеживание готово · покажи одну кисть":t("Отслеживание готово · держи руки в кадре");
    }
    updatePrimary();
  }else if(state==="starting"){
    lastSummaryReason = t(summaryHint());
    armHint.reset();
    reachHintUntil = -Infinity;
    poseReady=false;
    setupState.textContent=t("Запрашиваем доступ к камере…");
    updatePrimary();
  }else if(state==="loading"){
    loadingModel = true;
    poseReady=false;
    setupState.textContent=t("Камера включена · загружаем распознавание…");
    updatePrimary();
  }
}

function processStrike(strike,{recordHistory=true,haptic=true}={}){
  clearTimeout(relightTimer);resetCandleOnly();
  const level=round.active&&roundLevel?roundLevel:progression.current();
  const intensity=normalizeStrikeIntensity(strike.peakSpeed,analyzer.profile);
  const result=session.strike({speed:intensity.trainingSpeed,alignment:strike.straightness,distance:level.distance});
  const hand=strike.hand==="left"?"L":"R";
  renderFlame(result,`${hand} · ${intensity.ratio.toFixed(2)}× ref · ${Math.round(strike.straightness*100)}% straight`);
  if(recordHistory)saveAttempt(strike,result,level,intensity);
  if(haptic)hapticFor(result);

  if(round.active){
    const success=progression.evaluate(result,roundLevel);
    const roundState=round.record({
      score:result.score.score,
      success,
      peakSpeed:strike.peakSpeed,
      straightness:strike.straightness,
      intensityRatio:intensity.ratio,
    });
    showCoach(strike,result);
    updateRound(roundState);

    if(roundState.complete){
      const completed=progression.completeRound({successes:roundState.successes});
      const insight=buildRoundInsight(round.attempts);
      const sessionSummary=trainingSessionReview.recordRound({
        levelId:completed.completedLevel.id,
        roundSummary:roundState,
        insight,
      });
      lastFieldRoundEvidence={
        levelId:completed.completedLevel.id,
        levelName:completed.completedLevel.name,
        attempts:roundState.attempts,
        successes:roundState.successes,
        averageScore:roundState.averageScore,
        bestIntensityRatio:roundState.bestIntensityRatio,
        bestStraightness:roundState.bestStraightness,
        repeatabilityIndex:insight.repeatabilityIndex,
        limiter:insight.limiter,
      };
      syncFieldPackButton();
      renderSessionReview(sessionSummary);
      lastRoundOutcome=completed;
      roundLevel=null;
      updateLevel();updatePrimary();
      coachOutcome.textContent=completed.levelUp?`Level complete. Next: ${completed.level.name}.`:`Round complete: ${roundState.successes}/5 target hits. Reach ${progression.requiredSuccesses}/5 to advance.`;
      if(completed.levelUp)coachCues.innerHTML="<li>The completed round stays attached to its original goal; the new level begins only when you start again.</li>";
      setTimeout(()=>roundSummary.scrollIntoView({behavior:"smooth",block:"nearest"}),250);
    }
  }else{
    showCoach(strike,result);
    if(!round.complete)coachOutcome.textContent="Strike detected. Finish setup, then start a five-strike round.";
  }

  // The user can relight the virtual candle; a completed strike never ends practice.
  return result;
}

function finishCalibration(){
  if(!calibrating)return;
  calibrating=false;
  calibrationClock.reset();
  const profile=analyzer.finishCalibration();
  calibrated=Boolean(profile.ok);
  setupState.textContent=profile.ok
    ?"Ready · personal motion reference set"
    :profile.reason==="movement-too-slow"
      ?"Calibration failed · make 3–5 clear comfortable punches"
      :"Calibration failed · keep your full upper body visible";
  updatePrimary();
}

// The live UI uses the continuous CV engine. Old round/calibration functions
// remain isolated for the opt-in engineering demo and trace replay.
function updateFreePracticeLive({frame,analysis,strike,response,state,strikeCount}){
  if(!frame)return;
  if(frame.diagnostics){
    if(frame.diagnostics.delegate)modelBackendEl.textContent=frame.diagnostics.delegate;
    inferenceEl.textContent=Number.isFinite(frame.diagnostics.inferenceMs)?`${Math.round(frame.diagnostics.inferenceMs)} ms`:"—";
    busySkipsEl.textContent=Number.isFinite(frame.diagnostics.busySkipsPerSecond)?String(frame.diagnostics.busySkipsPerSecond):"—";
    const report=deviceDiagnostics.add({fps:frame.fps,timestampMs:frame.timestampMs,...frame.diagnostics});
    deviceReadinessEl.textContent=({insufficient:t("Собираем данные…"),ready:t("Готово"),constrained:t("Нагрузка повышена"),limited:t("Устройство ограничено")})[report.status]||t("Собираем данные…");
    deviceReadinessEl.dataset.state=report.status;
    deviceReportExport.disabled=report.status==="insufficient";
    syncFieldPackButton();
  }
  if(!handFieldMode&&traceRecorder.active){
    traceRecorder.add(frame);
    traceStatus.textContent=`Recording · ${traceRecorder.frames.length} frames`;
    if(!traceRecorder.active){
      traceToggle.textContent="Start motion trace";
      traceExport.disabled=traceRecorder.frames.length===0;
      traceStatus.textContent=`Trace capped · ${traceRecorder.frames.length} frames`;
    }
  }
  if(handFieldMode){
    // Hand analyzer has different metrics and no anatomical left/right label.
    // Do not display Pose skeleton or retain hand coordinates.
    drawPose(null);
    fpsEl.textContent=Number.isFinite(frame.fps)?String(Math.round(frame.fps)):"—";
    leftSpeedEl.textContent="—";
    rightSpeedEl.textContent="—";
    candleRenderer.sampleTrackingBudget?.(frame.fps,performance.now());
    const ready=Boolean(analysis?.quality?.ok);
    const reason=analysis?.quality?.reasons?.[0]??"";
    cameraCard.dataset.trackingReason=reason;
    cameraCard.dataset.pose=ready?"ready":"adjust";
    qualityEl.textContent=ready?"Кисть в кадре":"Нет уверенного отслеживания";
    setupState.textContent=handFramingMessage(analysis);
  }else{
    // Use the same receipt instant as the analyzer's frameToResultMs check.
    // Re-reading the clock after analysis could reject a confirmed impulse
    // only in the journal when callback work crosses the 180 ms boundary.
    const now = Number.isFinite(frame.receivedAtMs) ? frame.receivedAtMs : performance.now();
    const {fps, timestampMs} = frame;
    if (!wrist.update(frame, now, analysis.quality.ok)) responseUntil = -Infinity;
    if (strike) lastImpulseAt = now;
    const previousSeconds = progress.seconds;
    const previousMovements = progress.movements;
    progress.observe({timestampMs, fps, valid:analysis.quality.ok, confirmed:!!strike}, now);
    if (progress.movements !== previousMovements) {
      // Keep the accepted side tied to this count, independent of UI language.
      liveCount.dataset.lastHand = strike?.hand === "left" ? "L" : strike?.hand === "right" ? "R" : "?";
      responses.confirm(previousMovements, progress.movements);
    }
    if (progress.seconds !== previousSeconds) liveTime.textContent = clock(progress.seconds);
    if (now - lastMonitorUpdate >= 250 || strike) {
      videoRate.textContent = Number.isFinite(frame.diagnostics?.videoFps) ? String(frame.diagnostics.videoFps) : "—";
      liveRate.textContent = Number.isFinite(fps) ? String(fps) : "—";
      liveCount.textContent = String(progress.movements);
      lastMonitorUpdate = now;
    }
    drawPose(frame.landmarks);
    // A well-tracked sideways reach is still valid tracking time. Show
    // the correction separately without creating a hit or changing the rate.
    if (!analysis.quality.ok || strike) reachHintUntil = -Infinity;
    else if (analysis.directionReason === "not-forward") reachHintUntil = now + 1800;
    const reach = analysis.directionReason || (now < reachHintUntil ? "not-forward" : null);
    const hints = armHint.update(analysis.quality.armMask, timestampMs, analysis.quality.reasons);
    const reasons = analysis.quality.ok && reach ? [reach] : hints;
    const reachState = reach ? "adjust" : "idle";
    if (cameraCard.dataset.reach !== reachState) cameraCard.dataset.reach = reachState;
    const status = progress.status(now);
    if (status === "slow") airLink.hidden = false;
    const light = target.dataset.rendererKind === "fallback";
    const videoFps = frame.diagnostics?.videoFps;
    lastSummaryReason = t(summaryHint(reasons, status, light, videoFps));
    const hint = originalHint(reasons, status, light, videoFps);
    lastGuidance = t(hint);
    if (setupState.textContent !== lastGuidance) setupState.textContent = lastGuidance;
    fpsEl.textContent = Number.isFinite(fps) ? String(fps) : "—";
    cameraCard.dataset.pose = !analysis.metrics ? "missing" : state === "practicing" ? "ready" : "adjust";
    qualityEl.textContent = !analysis.metrics ? t("Человек не найден")
      : analysis.quality.ok ? t("В кадре") : t("Проверь отслеживание");
    const speedText = speed => Number.isFinite(speed) ? speed.toFixed(1) + " " + t("усл. ед./с") : "—";
    leftSpeedEl.textContent = speedText(analysis.metrics?.leftWristSpeed);
    rightSpeedEl.textContent = speedText(analysis.metrics?.rightWristSpeed);
  }
  if(strike&&response){
    const hand=strike.hand==="left"?"Левая":"Правая";
    candleRenderer.setState(response.flame);
    candleRenderer.triggerImpulse(response.visualImpulse);
    flameState.textContent=response.flame.extinguished?t("Пламя погасло"):response.flame.instability>.65?t("Пламя колеблется"):t("Пламя движется");
    score.textContent=response.visualImpulse.toFixed(2);
    lastStrike.textContent=handFieldMode?"Приближение кисти · условный отклик":t(`${hand} рука · относительное движение`);
    roundCount.textContent=String(strikeCount);
    hitFeedback.textContent=response.flame.extinguished?t("Пламя погасло"):t("Пламя движется");
    hitFeedback.classList.remove("show");void hitFeedback.offsetWidth;hitFeedback.classList.add("show");
    clearTimeout(hitTimer);hitTimer=setTimeout(()=>hitFeedback.classList.remove("show"),1100);
    if(navigator.vibrate)navigator.vibrate(response.flame.extinguished?[28,18,36]:18);
  }
  updatePrimary();
}

function updateLive(result){
  if(result.diagnostics){
    if(result.diagnostics.delegate)modelBackendEl.textContent=result.diagnostics.delegate;
    inferenceEl.textContent=Number.isFinite(result.diagnostics.inferenceMs)?`${Math.round(result.diagnostics.inferenceMs)} ms`:"—";
    busySkipsEl.textContent=Number.isFinite(result.diagnostics.busySkipsPerSecond)?String(result.diagnostics.busySkipsPerSecond):"—";
    const deviceReport=deviceDiagnostics.add({fps:result.fps,timestampMs:result.timestampMs,...result.diagnostics});
    const labels={insufficient:"Collecting…",ready:"Ready",constrained:"Constrained",limited:"Limited"};
    deviceReadinessEl.textContent=labels[deviceReport.status]||"Collecting…";
    deviceReadinessEl.dataset.state=deviceReport.status;
    deviceReportExport.disabled=deviceReport.status==="insufficient";
    syncFieldPackButton();
  }
  if(traceRecorder.active){
    traceRecorder.add(result);
    traceStatus.textContent=`Recording · ${traceRecorder.frames.length} frames`;
    if(!traceRecorder.active){
      traceToggle.textContent="Start motion trace";
      traceExport.disabled=traceRecorder.frames.length===0;
      traceStatus.textContent=`Trace capped · ${traceRecorder.frames.length} frames`;
    }
  }
  drawPose(result.landmarks);
  const analysis=analyzer.analyze(result);

  if(!analysis.metrics){
    cameraCard.dataset.pose="missing";
    poseReadiness.update(false);
    qualityEl.textContent="No pose";
    if(calibrating){
      calibrationClock.update({timestampMs:result.timestampMs,valid:false});
      setupState.textContent="Calibration paused · body not detected";
    }else if(poseReady){
      setupState.textContent="Step fully into frame";
    }
    updatePrimary();
    return;
  }

  const readiness=poseReadiness.update(analysis.quality.ok);
  cameraCard.dataset.pose=readiness.ready?"ready":analysis.quality.ok?"stabilizing":"adjust";
  fpsEl.textContent=String(analysis.metrics.fps);
  leftSpeedEl.textContent=`${analysis.metrics.leftWristSpeed.toFixed(1)} m/s`;
  rightSpeedEl.textContent=`${analysis.metrics.rightWristSpeed.toFixed(1)} m/s`;
  qualityEl.textContent=analysis.calibrating
    ?analysis.quality.ok?"Calibrating":"Paused"
    :readiness.ready?"Ready":analysis.quality.ok?"Hold position":analysis.quality.reasons.join(" · ");

  if(calibrating){
    const clock=calibrationClock.update({
      timestampMs:result.timestampMs,
      valid:analysis.quality.ok,
    });
    if(analysis.quality.ok){
      setupState.textContent=`Move now · ${(clock.remainingMs/1000).toFixed(1)} s valid`;
    }else{
      setupState.textContent="Calibration paused · adjust framing";
    }
    if(clock.complete)finishCalibration();
  }else{
    setupState.textContent=calibrated
      ?"Ready for round"
      :readiness.ready
        ?"Pose stable · calibrate next"
        :analysis.quality.ok
          ?"Hold position…"
          :"Adjust framing";
  }

  updatePrimary();
  if(analysis.strike&&cameraStarted&&!trainingPaused)processStrike(analysis.strike);
}

let cameraGeneration = 0;
async function startCameraFlow(){
  responses.start();
  lastSummaryReason = t(summaryHint());
  progress = new OriginalProgress();
  liveTime.textContent = "0:00";
  liveCount.textContent = "0";
  delete liveCount.dataset.lastHand;
  liveRate.textContent = "—";
  lastGuidance = "";
  armHint.reset();
  reachHintUntil = -Infinity;
  lastMonitorUpdate = -Infinity;
  const generation = ++cameraGeneration;
  trainingSessionReview.reset();
  lastFieldRoundEvidence=null;
  renderSessionReview();
  syncFieldPackButton();
  deviceDiagnostics.reset();
  deviceReadinessEl.textContent=t("Собираем данные…");
  deviceReadinessEl.dataset.state="insufficient";
  deviceReportExport.disabled=true;
  cameraIssue = "";
  loadingModel = false;
  cameraBusy=true;updatePrimary();
  try{
    if(round.active)round.reset();
    freePractice.stop();
    poseReady=false;
    await freePractice.start();
    if (generation !== cameraGeneration) return;
    if (freePractice.snapshot().state === "paused") throw new Error(cameraStatus.textContent);
    cameraStarted=true;trainingPaused=false;calibrated=false;cameraCard.dataset.camera="on";cameraCard.dataset.pose="loading";lab.dataset.live="on";cameraEmpty.hidden=true;stopCamera.disabled=false;
    resetCandleOnly();score.textContent="—";lastStrike.textContent=t("Ожидание");
    coachOutcome.textContent=t("Двигайся в своём темпе. Нет уровней и ограничения ударов.");
    coachCues.innerHTML="";
    startPracticeTick();
    syncRendererMode();
    setupState.textContent=poseReady?t("Камера готова · двигайся свободно"):t("Камера включена · загружаем распознавание…");
  }catch(error){
    if (generation !== cameraGeneration) return;
    freePractice.stop();
    stopPracticeTick();
    showCameraIssue(error);
    cameraStarted=false;
    lab.dataset.live="off";
  }
  cameraBusy=false;updatePrimary();
}
function startRound({simulation=false}={}){
  round.start();roundLevel=progression.current();lastRoundOutcome=null;roundSummary.hidden=true;roundInsight.hidden=true;updateRound();
  coachOutcome.textContent=simulation?t("Демонстрация свободного упражнения"):"Тренируйся в своём темпе. Ограничения по времени и ударам нет.";
  coachCues.innerHTML="";resetCandleOnly();score.textContent="—";lastStrike.textContent="Waiting";
}

function showPausedCamera(){
  progress.interrupt();
  lastGuidance = "";
  armHint.reset();
  reachHintUntil = -Infinity;
  liveRate.textContent = fpsEl.textContent = "—";
  qualityEl.textContent = "—";
  lastMonitorUpdate = -Infinity;
  stopPracticeTick();
  trainingPaused=true;
  if (!handFieldMode) {
    const flame = freePractice.snapshot().flame;
    candleRenderer.setState(flame);
    if (!flame.extinguished) flameState.textContent = t("Пламя спокойно");
  }
  syncRendererMode();
  cameraCard.dataset.camera="off";
  cameraCard.dataset.pose="off";
  cameraStatus.dataset.state="idle";
  cameraStatus.textContent=t("Камера на паузе");
  cameraEmpty.querySelector("strong").textContent=t("Камера на паузе");
  cameraEmpty.querySelector("span").textContent=t("Нажми «Продолжить», чтобы снова включить камеру.");
  cameraEmpty.hidden=false;
  setupState.textContent=t("Движения не отслеживаются · камера выключена");
  updatePrimary();
}
primaryAction.addEventListener("click",async()=>{
  if(!cameraStarted){startCameraFlow();return;}
  if(!trainingPaused){freePractice.pause();showPausedCamera();return;}
  const generation = ++cameraGeneration;
  cameraIssue = "";
  loadingModel = false;
  cameraBusy=true;updatePrimary();
  try{
    poseReady=false;
    await freePractice.resume();
    if (generation !== cameraGeneration) return;
    if (freePractice.snapshot().state === "paused") throw new Error(cameraStatus.textContent);
    trainingPaused=false;
    syncRendererMode();
    cameraCard.dataset.camera="on";
    cameraCard.dataset.pose="loading";
    cameraEmpty.hidden=true;
    startPracticeTick();
  }catch(error){
    if (generation !== cameraGeneration) return;
    showPausedCamera();
    showCameraIssue(error);
  }
  cameraBusy=false;updatePrimary();
});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden && cameraBusy){ endPractice(); return; }
  if(document.hidden&&cameraStarted&&!trainingPaused){
    freePractice.pause();
    showPausedCamera();
  }
});
function endPractice(){
  cameraIssue = "";
  ++cameraGeneration;
  if(traceRecorder.active){
    const trace=traceRecorder.stop();
    traceToggle.textContent="Start motion trace";
    traceExport.disabled=trace.frameCount===0;
    traceStatus.textContent=`Camera stopped · trace closed at ${trace.frameCount} frames.`;
  }
  if(calibrating){
    calibrating=false;
    calibrationClock.reset();
  }
  poseReadiness.reset();
  const finished = progress;
  if (cameraStarted && !handFieldMode) responses.end(finished, lastSummaryReason);
  progress = new OriginalProgress();
  freePractice.stop();stopPracticeTick();analyzer.reset();cameraStarted=false;cameraBusy=false;trainingPaused=false;poseReady=false;calibrated=false;cameraCard.dataset.camera="off";cameraCard.dataset.pose="off";lab.dataset.live="off";
  if (!handFieldMode) finishJournal(finished);
  syncRendererMode();
  resetCandleOnly();
  ctx.clearRect(0,0,overlay.width,overlay.height);cameraEmpty.hidden=false;
  cameraEmpty.querySelector("strong").textContent=t("Камера пока выключена");
  cameraEmpty.querySelector("span").textContent=t("Включается только по твоему выбору.");
  cameraStatus.dataset.state="idle";cameraStatus.textContent=t("Камера выключена");
  stopCamera.disabled=true;qualityEl.textContent="—";fpsEl.textContent="—";modelBackendEl.textContent="—";inferenceEl.textContent="—";busySkipsEl.textContent="—";leftSpeedEl.textContent="—";rightSpeedEl.textContent="—";setupState.textContent=t("Камера не запущена");
  if(round.active){round.reset();roundLevel=null;lastRoundOutcome=null;roundSummary.hidden=true;roundInsight.hidden=true;coachOutcome.textContent=t("Упражнение завершено. Можно начать снова.");coachCues.innerHTML="";}
  updateRound();
  updatePrimary();
}
stopCamera.addEventListener("click", () => {
  endPractice();
  primaryAction.focus({preventScroll:true});
});
window.addEventListener("pagehide", () => {
  ++sceneGeneration;
  endPractice();
  clearTimeout(relightTimer);
  clearTimeout(hitTimer);
  candleRenderer?.dispose();
  candleRenderer = null;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && originalLanguage() !== lang) { location.reload(); return; }
  if (!candleRenderer) {
    candleRenderer = new FallbackCandleTarget(target);
    switchTarget(preferLight);
  }
});
let nextDemo = "#demo-tilt";
tryDemo.onclick = () => root.querySelector(nextDemo).click();
for (const [id, values] of [
  ["demo-tilt", {speed: 7, alignment: 0.9, distance: 0.3}],
  ["demo-out", {speed: 12, alignment: 1, distance: 0.1}],
]) {
  root.querySelector("#" + id).onclick = () => {
    if (cameraStarted || cameraBusy) return;
    resetCandleOnly();
    nextDemo = id === "demo-tilt" ? "#demo-out" : "#demo-tilt";
    demoLabel.hidden = false;
    const response = session.strike(values);
    renderFlame(response, t("Демо без камеры"));
    if (!response.flame.extinguished) {
      let last = performance.now();
      const animate = now => {
        candleRenderer.setState(session.flame.step((now - last) / 1000));
        last = now;
        demoFrame = requestAnimationFrame(animate);
      };
      demoFrame = requestAnimationFrame(animate);
    }
    scheduleRelight();
  };
}

function syncOutputs(){root.querySelector("#speed-out").value=Number(speed.value).toFixed(1);root.querySelector("#alignment-out").value=`${Math.round(Number(alignment.value)*100)}%`;root.querySelector("#distance-out").value=`${Math.round(Number(distance.value)*100)} cm`;}
[speed,alignment,distance].forEach((input)=>input.addEventListener("input",syncOutputs));syncOutputs();

root.querySelector("#demo-round").addEventListener("click",()=>startRound({simulation:true}));
root.querySelector("#controls").addEventListener("submit",(event)=>{
  event.preventDefault();
  const straightness=Number(alignment.value),peakSpeed=Number(speed.value)/2.5,strike={hand:"right",peakSpeed,straightness};
  if(round.active)processStrike(strike,{recordHistory:false,haptic:false});
  else renderFlame(session.strike({speed:Number(speed.value),alignment:straightness,distance:Number(distance.value)}),"Simulation");
});
root.querySelector("#reset").addEventListener("click",()=>{clearTimeout(relightTimer);if(cameraStarted)freePractice.relight();resetCandleOnly();score.textContent="—";lastStrike.textContent=t("Ожидание");coachOutcome.textContent=cameraStarted||round.active?t("Свободная тренировка продолжается."):t("Начни упражнение, когда будешь готов.");coachCues.innerHTML="";});
root.querySelector("#clear-history").addEventListener("click",()=>{attempts=[];writeHistory();renderHistory();});

traceToggle.addEventListener("click",()=>{
  if(handFieldMode)return;
  if(traceRecorder.active){
    const trace=traceRecorder.stop();
    traceToggle.textContent="Start motion trace";
    traceExport.disabled=trace.frameCount===0;
    traceClear.disabled=trace.frameCount===0;
    traceStatus.textContent=`Recorded ${trace.frameCount} frames. Kept in this tab until cleared or re-recorded.`;
    syncFieldPackButton();
    return;
  }
  if(!cameraStarted||!poseReady){
    traceStatus.textContent="Start the camera and wait for the motion model first.";
    return;
  }
  traceRecorder.start({detectorProfile:analyzer.profile});
  importedTrace=null;
  traceReplay.disabled=true;
  traceClear.disabled=false;
  traceToggle.textContent="Stop motion trace";
  traceExport.disabled=true;
  traceStatus.textContent="Recording numeric pose data…";
  syncFieldPackButton();
});

deviceReportExport.addEventListener("click",()=>{
  const report=deviceDiagnostics.report();
  if(report.status==="insufficient"){
    traceStatus.textContent="Device report needs a little more live camera data.";
    return;
  }
  const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=`candle-strike-device-report-${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  traceStatus.textContent=`Exported device performance report · ${report.status} · ${report.sampleCount} samples.`;
});

traceExport.addEventListener("click",()=>{
  if(handFieldMode)return;
  const trace=traceRecorder.export();
  if(!trace.frameCount){
    traceStatus.textContent="No trace to export.";
    return;
  }
  const blob=new Blob([JSON.stringify(trace,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=`candle-strike-motion-trace-${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  traceStatus.textContent=`Exported ${trace.frameCount} numeric frames.`;
});

fieldPackExport.addEventListener("click",()=>{
  if(handFieldMode)return;
  const built=buildFieldTestPack({
    motionTrace:traceRecorder.export(),
    deviceReport:deviceDiagnostics.report(),
    roundEvidence:lastFieldRoundEvidence,
  });
  if(!built.ok){
    traceStatus.textContent=`Field-test pack unavailable · ${built.reason}`;
    syncFieldPackButton();
    return;
  }
  const blob=new Blob([JSON.stringify(built.value,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=`candle-strike-field-test-${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  traceStatus.textContent=`Exported field-test pack · ${built.value.motionTrace.frameCount} motion frames + latest candle round.`;
});

traceImport.addEventListener("change",async()=>{
  if(handFieldMode)return;
  const file=traceImport.files?.[0];
  importedTrace=null;
  traceReplay.disabled=true;
  if(!file)return;
  try{
    // Reject untrusted oversized traces before reading or parsing JSON.
    if(file.size>5*1024*1024)throw new Error("trace-file-too-large");
    const parsed=JSON.parse(await file.text());
    const validation=validateMotionTrace(parsed);
    if(!validation.ok)throw new Error(validation.reason);
    importedTrace=parsed;
    traceReplay.disabled=false;
    traceClear.disabled=false;
    traceStatus.textContent=`Loaded ${validation.frameCount} frames locally for replay.`;
  }catch(error){
    traceStatus.textContent=`Import failed · ${error?.message||"invalid JSON"}`;
  }
});

traceReplay.addEventListener("click",async()=>{
  if(handFieldMode)return;
  if(!importedTrace||replayingTrace)return;
  if(cameraStarted){
    traceStatus.textContent="Stop the live camera before replaying a trace.";
    return;
  }
  replayingTrace=true;
  traceReplay.disabled=true;
  analyzer.reset();
  if(importedTrace.detectorProfile)analyzer.applyProfile(importedTrace.detectorProfile);
  let strikes=0;
  traceStatus.textContent="Replaying trace analysis…";
  try{
    await replayMotionTrace(importedTrace,{
      speed:4,
      onFrame:(frame)=>{
        const analysis=analyzer.analyze(frame);
        if(analysis.strike){
          strikes+=1;
          processStrike(analysis.strike,{recordHistory:false,haptic:false});
        }
      },
    });
    traceStatus.textContent=`Replay complete · ${strikes} strike event${strikes===1?"":"s"} detected.`;
  }catch(error){
    traceStatus.textContent=`Replay failed · ${error?.message||"unknown error"}`;
  }finally{
    replayingTrace=false;
    traceReplay.disabled=false;
  }
});


traceClear.addEventListener("click",()=>{
  if(traceRecorder.active){
    traceRecorder.stop();
  }
  traceRecorder.reset();
  importedTrace=null;
  replayingTrace=false;
  traceImport.value="";
  traceToggle.textContent="Start motion trace";
  traceExport.disabled=true;
  traceReplay.disabled=true;
  traceClear.disabled=true;
  traceStatus.textContent="Trace cleared from this tab.";
  syncFieldPackButton();
});

switchTarget(preferLight);
