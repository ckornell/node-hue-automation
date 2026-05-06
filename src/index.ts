import 'dotenv/config';
import https from 'node:https';
import { ZIGBEE_IDS } from './bathroom.js';
import { activateSmartScene } from './hue.js';
import { log } from './log.js';
import { parseSseBuffer, type SseEvent } from './sse-parse.js';
import { payloadHasBathroomTrigger } from './types.js';

interface Config {
  bridgeIp: string;
  appKey: string;
  bathroomSceneId: string;
}

function loadConfig(): Config {
  const bridgeIp = process.env.HUE_BRIDGE_IP;
  const appKey = process.env.HUE_APP_KEY;
  const bathroomSceneId = process.env.HUE_BATHROOM_SCENE_ID;
  if (!bridgeIp) throw new Error('HUE_BRIDGE_IP missing in .env');
  if (!appKey) throw new Error('HUE_APP_KEY missing in .env');
  if (!bathroomSceneId) throw new Error('HUE_BATHROOM_SCENE_ID missing in .env');
  return { bridgeIp, appKey, bathroomSceneId };
}

const RECONNECT_MS = 5_000;

async function handleTrigger(config: Config): Promise<void> {
  log('bathroom on → smart scene');
  try {
    await activateSmartScene(config.bridgeIp, config.appKey, config.bathroomSceneId);
  } catch (err) {
    log(`activateSmartScene failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function handleEvent(config: Config, e: SseEvent): void {
  if (e.event !== 'message') return;
  let payload: unknown;
  try {
    payload = JSON.parse(e.data);
  } catch {
    log('failed to parse SSE payload');
    return;
  }
  if (payloadHasBathroomTrigger(payload, ZIGBEE_IDS)) {
    log('got bathroom events');
    void handleTrigger(config);
  }
}

function connect(config: Config): void {
  let buffer = '';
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
      path: '/eventstream/clip/v2',
      method: 'GET',
      headers: {
        'hue-application-key': config.appKey,
        accept: 'text/event-stream',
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
      log('SSE stream open');
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => {
        buffer = parseSseBuffer(buffer + chunk, (e) => handleEvent(config, e));
      });
      res.on('end', () => reconnect('stream end'));
      res.on('error', (err) => reconnect(`stream error: ${err.message}`));
    }
  );
  req.on('error', (err) => reconnect(`request error: ${err.message}`));
  req.end();
}

function main(): void {
  const config = loadConfig();
  log('hue-sync started');
  connect(config);
}

main();
