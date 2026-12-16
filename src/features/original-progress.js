// The input is an analyzer decision. No images or landmarks enter the journal.
const prefix = "svecha.original.session.v1.";
const maxSessions = 30;

export class OriginalProgress {
  validMs = 0;
  movements = 0;
  lastValid = null;
  lastResult = null;
  newest = -Infinity;
  slowSince = null;

  interrupt() {
    this.lastValid = null;
    this.newest = -Infinity;
    this.lastResult = null;
    this.slowSince = null;
  }

  observe({timestampMs, fps, valid, confirmed}, now) {
    if (!Number.isFinite(timestampMs) || timestampMs <= this.newest || timestampMs > now) {
      this.lastValid = null;
      return;
    }
    // A stalled worker has supplied no cadence samples during the interruption.
    if (this.status(now) === "stalled") this.slowSince = null;
    this.newest = timestampMs;
    this.lastResult = now;
    this.slowSince = fps < 20 ? this.slowSince ?? now : null;
    // Journal filter only. Do not alter the analyzer or score physics.
    if (!valid || !(fps >= 20) || now - timestampMs > 180) {
      this.lastValid = null;
      return;
    }
    const gap = this.lastValid === null ? 0 : timestampMs - this.lastValid;
    if (gap > 0 && gap <= 180) this.validMs += gap;
    this.lastValid = timestampMs;
    if (confirmed) this.movements++;
  }

  status(now) {
    if (this.lastResult === null) return "waiting";
    if (now - this.lastResult > 1000) return "stalled";
    if (this.slowSince !== null && now - this.slowSince >= 3000) return "slow";
    return "receiving";
  }

  get seconds() { return Math.floor(this.validMs / 1000); }
}

function sessionKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys.sort().reverse();
}

export function recentSessions(storage) {
  return sessionKeys(storage).slice(0, maxSessions).flatMap(key => {
    try {
      const {at, seconds, movements} = JSON.parse(storage.getItem(key));
      if (![at, seconds, movements].every(Number.isSafeInteger) ||
          at <= 0 || at > 8640000000000000 || seconds < 1 || movements < 0) return [];
      return [{at, seconds, movements}];
    } catch { return []; }
  });
}

export function savePractice(storage, practice) {
  if (practice.seconds < 1) return;
  const row = {at:Date.now(), seconds:practice.seconds, movements:practice.movements};
  // Independent keys keep simultaneous tabs from overwriting one another.
  storage.setItem(prefix + row.at + "." + crypto.randomUUID(), JSON.stringify(row));
  for (const key of sessionKeys(storage).slice(maxSessions)) storage.removeItem(key);
}

export function clearPractice(storage) {
  for (const key of sessionKeys(storage)) storage.removeItem(key);
}

export function originalHint(reasons, status, lightweight, videoFps) {
  if (status === "stalled") return "Нет новых кадров. Перезапусти камеру.";
  if (reasons.includes("no-pose")) return "Встань перед камерой, чтобы были видны плечи и руки";
  if (reasons.includes("poor-framing")) return "Держи плечи, руки и корпус в кадре";
  if (reasons.includes("left-wrist")) return "Покажи камере левое запястье.";
  if (reasons.includes("right-wrist")) return "Покажи камере правое запястье.";
  if (reasons.includes("left-elbow")) return "Покажи камере левый локоть.";
  if (reasons.includes("right-elbow")) return "Покажи камере правый локоть.";
  if (reasons.includes("arm-occluded")) return "Покажи камере обе руки и локти.";
  if (reasons.includes("low-visibility")) return "Повернись к свету и проверь кадр.";
  if (status === "slow" && Number.isFinite(videoFps) && videoFps < 20)
    return "Видео ниже 20 к/с. Добавь света и проверь частоту.";
  if (status === "slow") return lightweight
    ? "Меньше 20 Гц. Закрой лишние приложения."
    : "Меньше 20 Гц. Попробуй лёгкую сцену.";
  if (reasons.includes("low-frame-rate")) return "Проверяем частоту кадров…";
  if (reasons.includes("stale-frame")) return "Кадр запоздал. Дождись устойчивого отслеживания.";
  if (reasons.includes("body-geometry")) return "Покажи камере оба плеча и бёдра.";
  if (reasons.includes("stand-upright")) return "Выпрямись и выведи руку вперёд от плеча.";
  if (reasons.includes("face-camera")) return "Повернись лицом к камере.";
  if (reasons.includes("not-forward")) return "Выведи руку прямо вперёд от плеча.";
  if (reasons.length) return "Восстанавливаем отслеживание…";
  return "Всё готово · двигайся свободно";
}

const joint = {1:"left-elbow", 2:"right-elbow", 4:"left-wrist", 8:"right-wrist"};

// Debounce only the text, never the analysis or the reset on loss.
export class ArmHint {
  reset() { this.mask = null; this.last = this.since = null; }
  update(mask, t, reasons) {
    if (!joint[mask] || !Number.isFinite(t) || !reasons.includes("arm-occluded")
        || reasons.includes("stale-frame") || reasons.includes("tracking-gap")) {
      this.reset();
      return reasons;
    }
    if (mask !== this.mask || t <= this.last || t - this.last > 180) this.since = t;
    this.last = t;
    this.mask = mask;
    return t - this.since >= 240 ? [...reasons, joint[mask]] : reasons;
  }
}
