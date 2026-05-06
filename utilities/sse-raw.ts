/** biome-ignore-all lint/suspicious/noConsole: Utility file, logs acceptable */

import "dotenv/config";
import https from "node:https";

const bridgeIp = process.env.HUE_BRIDGE_IP;
const appKey = process.env.HUE_APP_KEY;
if (!bridgeIp) throw new Error("HUE_BRIDGE_IP missing");
if (!appKey) throw new Error("HUE_APP_KEY missing");

const req = https.request(
  {
    host: bridgeIp,
    path: "/eventstream/clip/v2",
    method: "GET",
    headers: {
      "hue-application-key": appKey,
      accept: "text/event-stream",
    },
    rejectUnauthorized: false,
  },
  (res) => {
    console.log(`[status] ${res.statusCode}`);
    console.log(`[headers] ${JSON.stringify(res.headers)}`);
    res.setEncoding("utf8");
    res.on("data", (chunk: string) => {
      process.stdout.write(`[chunk ${chunk.length}b]\n${chunk}\n---\n`);
    });
    res.on("end", () => console.log("[end]"));
  },
);
req.on("error", (err) => console.error("[err]", err));
req.end();
