import { describe, expect, it } from 'vitest';
import { AmiFramer, amiField, formatAmiMessage, parseAmiMessage } from '../../shared/ami/protocol.js';

describe('AMI framing', () => {
  it('round-trips a message', () => {
    const text = formatAmiMessage({ Event: 'Cdr', UniqueID: '1764936000.42' });
    expect(text).toBe('Event: Cdr\r\nUniqueID: 1764936000.42\r\n\r\n');
    expect(parseAmiMessage(text)).toEqual({ Event: 'Cdr', UniqueID: '1764936000.42' });
  });

  it('keeps colons inside values', () => {
    expect(parseAmiMessage('StartTime: 2025-12-05 12:00:00')).toEqual({ StartTime: '2025-12-05 12:00:00' });
  });

  it('reassembles messages split across TCP chunks', () => {
    const framer = new AmiFramer();
    const stream = 'Event: A\r\nX: 1\r\n\r\nEvent: B\r\nX: 2\r\n\r\n';
    const chunks = [stream.slice(0, 7), stream.slice(7, 20), stream.slice(20)];
    const received = chunks.flatMap((chunk) => framer.push(chunk));
    expect(received).toEqual([
      { Event: 'A', X: '1' },
      { Event: 'B', X: '2' },
    ]);
  });

  it('looks fields up case-insensitively', () => {
    expect(amiField({ Uniqueid: '1.1' }, 'UniqueID')).toBe('1.1');
  });
});
