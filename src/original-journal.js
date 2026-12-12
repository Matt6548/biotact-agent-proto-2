import { clearPractice, recentSessions, savePractice } from "./features/original-progress.js";

export function clock(seconds) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function connectJournal(root, lang, t) {
  const panel = root.querySelector("#journal");
  const list = root.querySelector("#sessions");
  const clear = root.querySelector("#clear-sessions");
  const notice = root.querySelector("#storage-notice");
  const dates = new Intl.DateTimeFormat(lang, {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

  function unavailable() {
    notice.textContent = t("История недоступна в этом браузере.");
    clear.disabled = true;
  }

  function refresh() {
    list.replaceChildren();
    let sessions;
    try {
      sessions = recentSessions(localStorage);
    } catch {
      unavailable();
      return;
    }
    const seconds = sessions.reduce((sum, row) => sum + row.seconds, 0);
    const movements = sessions.reduce((sum, row) => sum + row.movements, 0);
    root.querySelector("#session-count").textContent = sessions.length;
    root.querySelector("#all-time").textContent = clock(seconds);
    root.querySelector("#all-movements").textContent = movements;
    clear.disabled = sessions.length === 0;
    notice.textContent = sessions.length ? t("Последние 30 занятий в этом браузере.")
      : t("Здесь появятся занятия с камерой от одной секунды уверенного отслеживания.");
    for (const row of sessions) {
      const item = document.createElement("li");
      for (const value of [dates.format(row.at), clock(row.seconds), t("Движения") + " · " + row.movements]) {
        const cell = document.createElement("span");
        cell.textContent = value;
        item.append(cell);
      }
      list.append(item);
    }
  }

  clear.onclick = () => {
    if (!window.confirm(t("Удалить историю занятий со свечой на этом устройстве?"))) return;
    try {
      clearPractice(localStorage);
      refresh();
      panel.querySelector("summary").focus();
    } catch { unavailable(); }
  };
  panel.addEventListener("toggle", () => { if (panel.open) refresh(); });
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", refresh);
  refresh();
  return (practice) => {
    if (!practice.seconds) return;
    try {
      savePractice(localStorage, practice);
      refresh();
    } catch { unavailable(); }
  };
}
