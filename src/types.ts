export function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null;
}

export function isBathroomConnected(
  item: unknown,
  bathroomIds: ReadonlySet<string>,
): boolean {
  if (!isRecord(item)) return false;
  if (item.type !== "zigbee_connectivity") return false;
  if (item.status !== "connected") return false;
  if (typeof item.id !== "string") return false;
  return bathroomIds.has(item.id);
}

export function payloadHasBathroomTrigger(
  payload: unknown,
  bathroomIds: ReadonlySet<string>,
): boolean {
  if (!Array.isArray(payload)) return false;
  for (const container of payload) {
    if (!isRecord(container)) continue;
    const data = container.data;
    if (!Array.isArray(data)) continue;
    for (const item of data) {
      console.log("Bathroom Trigger Eval", item);
      if (isBathroomConnected(item, bathroomIds)) return true;
    }
  }
  return false;
}
