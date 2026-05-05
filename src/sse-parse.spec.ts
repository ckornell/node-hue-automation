import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSseBlock, parseSseBuffer, type SseEvent } from './sse-parse.js';

describe('parseSseBlock', () => {
  it('parses a single data line with default event name', () => {
    assert.deepEqual(parseSseBlock('data: hello'), { event: 'message', data: 'hello' });
  });

  it('parses event + data', () => {
    assert.deepEqual(parseSseBlock('event: update\ndata: {"x":1}'), {
      event: 'update',
      data: '{"x":1}',
    });
  });

  it('joins multiple data lines with newlines', () => {
    assert.deepEqual(parseSseBlock('data: line1\ndata: line2'), {
      event: 'message',
      data: 'line1\nline2',
    });
  });

  it('returns null when there are no data lines', () => {
    assert.equal(parseSseBlock('event: update\nid: 123'), null);
  });

  it('ignores comment lines starting with :', () => {
    assert.equal(parseSseBlock(': hi\n: heartbeat'), null);
  });

  it('strips a single leading space from data values', () => {
    assert.equal(parseSseBlock('data:  two-leading-spaces')?.data, ' two-leading-spaces');
  });
});

describe('parseSseBuffer', () => {
  it('dispatches multiple complete events', () => {
    const events: SseEvent[] = [];
    const remaining = parseSseBuffer('data: a\n\ndata: b\n\n', (e) => events.push(e));
    assert.equal(events.length, 2);
    assert.equal(events[0]?.data, 'a');
    assert.equal(events[1]?.data, 'b');
    assert.equal(remaining, '');
  });

  it('returns the trailing incomplete block as remainder', () => {
    const events: SseEvent[] = [];
    const remaining = parseSseBuffer('data: a\n\ndata: b\n', (e) => events.push(e));
    assert.equal(events.length, 1);
    assert.equal(remaining, 'data: b\n');
  });

  it('normalizes \\r\\n line endings', () => {
    const events: SseEvent[] = [];
    parseSseBuffer('data: x\r\n\r\n', (e) => events.push(e));
    assert.equal(events[0]?.data, 'x');
  });

  it('skips comment-only blocks', () => {
    const events: SseEvent[] = [];
    parseSseBuffer(': hi\n\ndata: real\n\n', (e) => events.push(e));
    assert.equal(events.length, 1);
    assert.equal(events[0]?.data, 'real');
  });

  it('preserves Hue-style event=update with id and data', () => {
    const events: SseEvent[] = [];
    parseSseBuffer('id: 1700000000:0\ndata: [{"type":"update"}]\nevent: update\n\n', (e) =>
      events.push(e)
    );
    assert.equal(events.length, 1);
    assert.equal(events[0]?.event, 'update');
    assert.equal(events[0]?.data, '[{"type":"update"}]');
  });
});
