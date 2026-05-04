import "dotenv/config";
import https from "node:https";
import { ZIGBEE_IDS } from "./bathroom.js";
import { activateScene } from "./hue.js";
import { log } from "./log.js";
import { SCENE_IDS } from "./scenes.js";
import { currentSceneName } from "./solar.js";
import { payloadHasBathroomTrigger } from "./types.js";

interface Config {
  bridgeIp: string;
  appKey: string;
  lat: number;
  lng: number;
}

function loadConfig(): Config {
  const bridgeIp = process.env.HUE_BRIDGE_IP;
  const appKey = process.env.HUE_APP_KEY;
  const latStr = process.env.HUE_LAT;
  const lngStr = process.env.HUE_LNG;
  if (!bridgeIp) throw new Error("HUE_BRIDGE_IP missing in .env");
  if (!appKey) throw new Error("HUE_APP_KEY missing in .env");
  if (!latStr) throw new Error("HUE_LAT missing in .env");
  if (!lngStr) throw new Error("HUE_LNG missing in .env");
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (Number.isNaN(lat)) throw new Error(`HUE_LAT not a number: ${latStr}`);
  if (Number.isNaN(lng)) throw new Error(`HUE_LNG not a number: ${lngStr}`);
  return { bridgeIp, appKey, lat, lng };
}

const RECONNECT_MS = 5_000;

async function handleTrigger(config: Config): Promise<void> {
  const now = new Date();

  const sceneName = currentSceneName(now, config.lat, config.lng);
  const sceneId = SCENE_IDS.get(sceneName);
  if (!sceneId || sceneId.startsWith("<")) {
    log(`no scene UUID configured for ${sceneName} — skipping`);
    return;
  }
  log(`bathroom on → ${sceneName}`);
  try {
    await activateScene(config.bridgeIp, config.appKey, sceneId);
  } catch (err) {
    log(
      `activateScene failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

interface SseEvent {
  event: string;
  data: string;
}

function parseSseBuffer(
  buffer: string,
  onEvent: (e: SseEvent) => void,
): string {
  let remaining = buffer.replace(/\r\n/g, "\n");
  while (true) {
    const idx = remaining.indexOf("\n\n");
    if (idx === -1) return remaining;
    const block = remaining.slice(0, idx);
    remaining = remaining.slice(idx + 2);
    let event = "message";
    const dataLines: string[] = [];
    for (const line of block.split("\n")) {
      if (line === "" || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      }
    }
    if (dataLines.length > 0) onEvent({ event, data: dataLines.join("\n") });
  }
}

function handleEvent(config: Config, e: SseEvent): void {
  if (e.event !== "message") return;
  let payload: unknown;
  try {
    payload = JSON.parse(e.data);
  } catch {
    log("failed to parse SSE payload");
    return;
  }
  if (payloadHasBathroomTrigger(payload, ZIGBEE_IDS)) {
    log("got bathroom events");
    void handleTrigger(config);
  }
}

function connect(config: Config): void {
  let buffer = "";
  let reconnected = false;
  const reconnect = (reason: string): void => {
    if (reconnected) return;
    reconnected = true;
    log(`SSE disconnect (${reason}) — reconnecting in ${RECONNECT_MS}ms`);
    setTimeout(() => connect(config), RECONNECT_MS);
  };

  const req = https.request(
    {
      host: config.bridgeIp,
      path: "/eventstream/clip/v2",
      method: "GET",
      headers: {
        "hue-application-key": config.appKey,
        Accept: "text/event-stream",
      },
      rejectUnauthorized: false,
    },
    (res) => {
      if (res.statusCode !== 200) {
        log(`SSE non-200 status: ${res.statusCode}`);
        res.resume();
        reconnect(`status ${res.statusCode}`);
        return;
      }
      log("SSE stream open");
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        buffer = parseSseBuffer(buffer + chunk, (e) => handleEvent(config, e));
      });
      res.on("end", () => reconnect("stream end"));
      res.on("error", (err) => reconnect(`stream error: ${err.message}`));
    },
  );
  req.on("error", (err) => reconnect(`request error: ${err.message}`));
  req.end();
}

function main(): void {
  const config = loadConfig();
  log("hue-sync started");
  connect(config);
}

main();
