import SunCalc from 'suncalc';
import type { SceneName } from './scenes.js';

export function currentSceneName(now: Date, lat: number, lng: number): SceneName {
  const t = SunCalc.getTimes(now, lat, lng);
  const midAfternoon = new Date((t.solarNoon.getTime() + t.goldenHour.getTime()) / 2);

  if (now < t.dawn || now >= t.night) return 'Nighttime';
  if (now < t.sunrise) return 'Storybook';
  if (now < t.solarNoon) return 'Shine';
  if (now < midAfternoon) return 'Arise';
  if (now < t.sunsetStart) return 'Unwind';
  if (now < t.dusk) return 'Storybook';
  return 'Nighttime';
}
