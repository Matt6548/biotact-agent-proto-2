import { WristSignal } from "./features/wrist-feedback.js";
import "./wrist-meter.css";

const labels = {
  ru:["Движение руки","Зачёт на паузе","Нужно 20 Гц для зачёта","Покажи руку и плечо"],
  uz:["Qo‘l harakati","Hisob to‘xtatildi","Hisob uchun 20 Hz kerak","Qo‘l va yelkani ko‘rsating"],
  en:["Hand motion","Scoring paused","20 Hz needed to score","Show hand and shoulder"]
};

export function wristMeter(parent) {
  const signal = new WristSignal();
  const box = document.createElement("div");
  box.className = "wrist-meter";
  box.hidden = true;
  box.innerHTML = '<span></span><i aria-hidden="true"><b></b></i><small></small>';
  parent.append(box);
  const [title, track, note] = box.children;
  function clear() {
    signal.clear();
    box.hidden = true;
  }
  function draw(now) {
    if (box.hidden) return 0;
    if (now-signal.time>350) { clear(); return 0; }
    const value = signal.value(now);
    track.firstChild.style.transform = "scaleX("+Math.abs(value).toFixed(2)+")";
    return value;
  }
  function update(frame, now, valid) {
    signal.sample(frame,now);
    if (!signal.points) return clear();
    const words = labels[document.documentElement.lang] || labels.ru;
    const visible = signal.points.some(Boolean);
    const message = !visible ? words[3] :
      valid ? "" : frame.fps<20 ? words[2] : words[1];
    if (title.textContent!==words[0]) title.textContent = words[0];
    if (note.textContent!==message) note.textContent = message;
    box.hidden = false;
    draw(now);
    return visible;
  }
  return {update,draw,clear};
}
