import { clock } from "./original-journal.js";
import { originalHint } from "./features/original-progress.js";

// Describe existing tracking decisions. This never changes acceptance or scoring.
export function summaryHint(reasons = [], status = "waiting", lightweight = false, videoFps) {
  if (status === "waiting") return "Ответы отслеживания ещё не получены. Повтори запуск камеры.";
  if (status === "stalled") return originalHint([], status, lightweight);
  if (!reasons.length) return "";
  const hint = originalHint(reasons, status, lightweight, videoFps);
  if (hint === "Проверяем частоту кадров…")
    return "Недостаточно данных для оценки частоты. Повтори попытку.";
  return hint === "Восстанавливаем отслеживание…"
    ? "Отслеживание было нестабильным. Повтори попытку." : hint;
}

// Read the journal's accepted aggregate. No new motion, time or score calculation.
export function responseText(before, after, three, t) {
  if (after !== before + 1) return "";
  if (before === 0 && after === 1) return t("Первое движение зачтено!");
  if (three && after === 3) return t("Три отклика! Продолжай свободно.");
  return t("Движения") + " · " + after;
}

export function summaryText({seconds, movements}, t, reason = "") {
  const lines = [t("Зачтено") + " " + clock(seconds) + " · " + t("Движения") + " " + movements];
  if (!movements) lines.push(t("Движение не подтверждено.") + (reason ? " " + reason : ""));
  if (seconds < 1) lines.push(t("Меньше секунды уверенного отслеживания. В журнале записи нет."));
  return lines;
}

export function connectResponses(root, t) {
  const mode = root.querySelector("#three-responses");
  const marks = mode.querySelectorAll("i");
  const count = mode.querySelector("small");
  const cue = root.querySelector("#confirmation");
  const summary = root.querySelector("#practice-summary");
  const intro = root.querySelector(".intro");
  const guideToggle = root.querySelector("#guide-toggle");
  let three = false;
  function paint(n) {
    for (const [index, mark] of marks.entries())
      mark.classList.toggle("lit", three && index < n);
    count.textContent = three ? Math.min(n,3) + "/3" : "";
  }
  mode.onclick = () => {
    three = !three;
    mode.setAttribute("aria-pressed", String(three));
    paint(0);
  };
  return {
    get finished() { return !summary.hidden; },
    lock(active) {
      if (mode.disabled !== active) mode.disabled = active;
      const hide = active && !three;
      if (mode.hidden !== hide) mode.hidden = hide;
    },
    start() {
      cue.textContent = "";
      summary.hidden = true;
      intro.classList.remove("finished");
      guideToggle.hidden = false;
      paint(0);
    },
    confirm(before, after) {
      const message = responseText(before, after, three, t);
      if (!message) return;
      paint(after);
      cue.textContent = message;
    },
    end(session, reason = "") {
      cue.textContent = "";
      intro.classList.add("finished");
      guideToggle.hidden = true;
      summary.replaceChildren(...summaryText(session,t,reason).map((text,i) => {
        const line = document.createElement(i ? "span" : "b");
        line.textContent = text;
        return line;
      }));
      summary.hidden = false;
    },
  };
}
