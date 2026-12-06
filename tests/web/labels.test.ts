import { describe, expect, it } from 'vitest';
import { pbxLabel } from '../../web/src/lib/labels';

describe('pbxLabel', () => {
  it('names known phone systems and shows others as stored', () => {
    expect(pbxLabel('freeswitch')).toBe('FreeSWITCH');
    // Rows saved by an older version can name a system this one dropped.
    expect(pbxLabel('asterisk')).toBe('asterisk');
  });
});
