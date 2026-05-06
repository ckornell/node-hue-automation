/** biome-ignore-all lint/suspicious/noConsole: Utility file, logs acceptable */
import "dotenv/config";
import { Agent, fetch } from "undici";
import { isRecord } from "../src/types.js";

const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

interface HueRoom {
  id: string;
  name: string;
}

interface HueScene {
  id: string;
  name: string;
  roomId: string;
}

function loadEnv(): { bridgeIp: string; appKey: string } {
  const bridgeIp = process.env.HUE_BRIDGE_IP;
  const appKey = process.env.HUE_APP_KEY;
  if (!bridgeIp) throw new Error("HUE_BRIDGE_IP missing in .env");
  if (!appKey) throw new Error("HUE_APP_KEY missing in .env");
  return { bridgeIp, appKey };
}

async function hueGet(
  bridgeIp: string,
  appKey: string,
  path: string,
): Promise<unknown> {
  const res = await fetch(`https://${bridgeIp}/clip/v2/resource/${path}`, {
    headers: { "hue-application-key": appKey },
    dispatcher,
  });
  if (!res.ok) {
    throw new Error(`Hue GET ${path} failed: ${res.status}`);
  }
  return res.json();
}

function parseRooms(payload: unknown): HueRoom[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) return [];
  const rooms: HueRoom[] = [];
  for (const item of payload.data) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string") continue;
    const meta = item.metadata;
    if (!isRecord(meta) || typeof meta.name !== "string") continue;
    rooms.push({ id: item.id, name: meta.name });
  }
  return rooms;
}

function parseScenes(payload: unknown): HueScene[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) return [];
  const scenes: HueScene[] = [];
  for (const item of payload.data) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string") continue;
    const meta = item.metadata;
    const group = item.group;
    if (!isRecord(meta) || typeof meta.name !== "string") continue;
    if (!isRecord(group) || typeof group.rid !== "string") continue;
    scenes.push({ id: item.id, name: meta.name, roomId: group.rid });
  }
  return scenes;
}

async function main(): Promise<void> {
  const { bridgeIp, appKey } = loadEnv();
  const [roomsRaw, scenesRaw] = await Promise.all([
    hueGet(bridgeIp, appKey, "room"),
    hueGet(bridgeIp, appKey, "smart_scene"),
  ]);
  const rooms = parseRooms(roomsRaw);
  const scenes = parseScenes(scenesRaw);

  const roomNames = new Map<string, string>();
  for (const r of rooms) roomNames.set(r.id, r.name);

  const byRoom = new Map<string, HueScene[]>();
  for (const s of scenes) {
    const list = byRoom.get(s.roomId) ?? [];
    list.push(s);
    byRoom.set(s.roomId, list);
  }

  for (const [roomId, sceneList] of byRoom) {
    const roomName = roomNames.get(roomId) ?? "(unknown room)";
    console.log(`\n${roomName}  (room ${roomId})`);
    for (const s of sceneList) {
      console.log(`  ${s.name.padEnd(20)}  ${s.id}`);
    }
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
