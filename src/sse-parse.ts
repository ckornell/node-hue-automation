export interface SseEvent {
  event: string;
  data: string;
}

export function parseSseBlock(block: string): SseEvent | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line === '' || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  }
  return dataLines.length > 0 ? { event, data: dataLines.join('\n') } : null;
}

export function parseSseBuffer(buffer: string, onEvent: (e: SseEvent) => void): string {
  let remaining = buffer.replace(/\r\n/g, '\n');
  let idx = remaining.indexOf('\n\n');
  while (idx !== -1) {
    const block = remaining.slice(0, idx);
    remaining = remaining.slice(idx + 2);
    const evt = parseSseBlock(block);
    if (evt) onEvent(evt);
    idx = remaining.indexOf('\n\n');
  }
  return remaining;
}
