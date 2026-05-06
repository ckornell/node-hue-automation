import { Agent, fetch } from 'undici';

const dispatcher = new Agent({ connect: { rejectUnauthorized: false } });

export async function activateSmartScene(
  bridgeIp: string,
  appKey: string,
  sceneId: string
): Promise<void> {
  const res = await fetch(`https://${bridgeIp}/clip/v2/resource/smart_scene/${sceneId}`, {
    method: 'PUT',
    headers: {
      'hue-application-key': appKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ recall: { action: 'activate' } }),
    dispatcher,
  });
  if (!res.ok) {
    throw new Error(`Hue PUT failed: ${res.status} ${await res.text()}`);
  }
}
