import SunCalc from "suncalc";
import type { SceneName } from "./scenes.js";

export function currentSceneName(
  now: Date,
  lat: number,
  lng: number,
): SceneName {
  const t = SunCalc.getTimes(now, lat, lng);
  if (now < t.dawn || now >= t.sunset) return "Nighttime";
  if (now < t.sunrise) return "Shine";
  if (now < t.goldenHourEnd) return "Arise";
  if (now < t.goldenHour) return "Storybook";
  return "Unwind";
}
