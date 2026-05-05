import 'dotenv/config';
import { currentSceneName } from '../src/solar.js';

interface Coords {
  lat: number;
  lng: number;
}

function loadCoords(): Coords {
  const latStr = process.env.HUE_LAT;
  const lngStr = process.env.HUE_LNG;
  if (!latStr) throw new Error('HUE_LAT missing in .env');
  if (!lngStr) throw new Error('HUE_LNG missing in .env');
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (Number.isNaN(lat)) throw new Error(`HUE_LAT not a number: ${latStr}`);
  if (Number.isNaN(lng)) throw new Error(`HUE_LNG not a number: ${lngStr}`);
  return { lat, lng };
}

function fmtTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function fmtDuration(ms: number): string {
  const totalMin = Math.round(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, ' ')}m`;
}

interface Window {
  name: string;
  start: Date;
  end: Date;
}

function buildWindows(now: Date, lat: number, lng: number): Window[] {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay);
  endOfDay.setDate(endOfDay.getDate() + 1);

  const windows: Window[] = [];
  const stepMs = 60_000;
  let cursor = new Date(startOfDay);
  let currentName = currentSceneName(cursor, lat, lng);
  let currentStart = new Date(cursor);

  while (cursor < endOfDay) {
    const next = new Date(Math.min(cursor.getTime() + stepMs, endOfDay.getTime()));
    const nextName = currentSceneName(next, lat, lng);
    if (nextName !== currentName) {
      windows.push({ name: currentName, start: currentStart, end: next });
      currentName = nextName;
      currentStart = next;
    }
    cursor = next;
  }

  windows.push({ name: currentName, start: currentStart, end: endOfDay });
  return windows;
}

function main(): void {
  const { lat, lng } = loadCoords();
  const now = new Date();
  const windows = buildWindows(now, lat, lng);

  // biome-ignore lint/suspicious/noConsole: This is an uncomplied, local only utility
  console.log(`Today's solar phases  (lat=${lat}, lng=${lng})\n`);
  for (const w of windows) {
    const dur = fmtDuration(w.end.getTime() - w.start.getTime());
    // biome-ignore lint/suspicious/noConsole: This is an uncomplied, local only utility
    console.log(`  ${w.name.padEnd(10)} ${fmtTime(w.start)} – ${fmtTime(w.end)}   (${dur})`);
  }
  // biome-ignore lint/suspicious/noConsole: This is an uncomplied, local only utility
  console.log(`\nNow: ${fmtTime(now)}  →  ${currentSceneName(now, lat, lng)}`);
}

try {
  main();
} catch (err) {
  // biome-ignore lint/suspicious/noConsole: This is an uncomplied, local only utility
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
