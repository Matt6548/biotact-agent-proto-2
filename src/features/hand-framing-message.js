// Presentation only: no recognition state, thresholds, coordinates or camera controls.
export function handFramingMessage(analysis) {
  if (analysis?.quality?.ok) return "Всё готово · двигайся свободно";
  const reason=analysis?.quality?.reasons?.[0];
  if (reason==="low-tracking-fps"||reason==="tracking-gap") return "Низкая скорость распознавания · снижаем нагрузку";
  if (reason==="ambiguous-hands") return "Оставь одну кисть в кадре";
  if (reason==="hand-partly-hidden"&&analysis?.framingHint==="too-small") return "Кисть слишком мала в кадре · спокойно измени положение руки";
  return "Покажи одну кисть целиком";
}
