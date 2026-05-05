import { Agent, fetch } from 'undici';

const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

export async function activateScene(
  bridgeIp: string,
  appKey: string,
  sceneId: string
): Promise<void> {
  const res = await fetch(`https://${bridgeIp}/clip/v2/resource/scene/${sceneId}`, {
    method: 'PUT',
    headers: {
      'hue-application-key': appKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ recall: { action: 'active' } }),
    dispatcher,
  });
  if (!res.ok) {
    throw new Error(`Hue PUT failed: ${res.status} ${await res.text()}`);
  }
}
