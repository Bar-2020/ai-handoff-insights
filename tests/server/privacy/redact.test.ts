import { describe, expect, it } from 'vitest';
import { maskDialled, maskNumber, redactText, redactTranscript } from '../../../server/privacy/redact.js';
import { makeTranscript } from '../../helpers/factories.js';

describe('redaction', () => {
  it('masks phone numbers in any language', () => {
    expect(redactText('My account phone is 052-1234567.')).toBe('My account phone is *******567.');
    expect(redactText('הטלפון בחשבון הוא 0521234567.')).toBe('הטלפון בחשבון הוא *******567.');
    expect(redactText('رقم الهاتف في الحساب 054 765 4321')).toBe('رقم الهاتف في الحساب *******321');
  });

  it('masks emails and long ID numbers', () => {
    expect(redactText('Write to dana.levi@example.co.il')).toBe('Write to [email]');
    expect(redactText('ID 123456782')).toBe('ID ******782');
  });

  it('masks numbers inside channel names and dial strings, not the channel sequence', () => {
    expect(maskDialled('SIP/0521234567-00000a1b')).toBe('SIP/*******567-00000a1b');
    expect(maskDialled('PJSIP/0521234567@trunk')).toBe('PJSIP/*******567@trunk');
    expect(maskDialled('Local/0521234567@out-0000002a;1')).toBe('Local/*******567@out-0000002a;1');
    expect(maskDialled('PJSIP/trunk-0000002a')).toBe('PJSIP/trunk-0000002a');
    expect(maskDialled('support,t')).toBe('support,t');
  });

  it('leaves prices, speeds and short numbers alone', () => {
    const text = 'The 1 Gbps plan is ₪129, due on the 10th, wait 2 minutes.';
    expect(redactText(text)).toBe(text);
  });

  it('redacts every turn and keeps the rest', () => {
    const transcript = makeTranscript({
      turns: [{ index: 0, speaker: 'caller', text: 'Call me on 0541112222', atSec: 0 }],
    });
    const redacted = redactTranscript(transcript);
    expect(redacted.turns[0]?.text).toBe('Call me on *******222');
    expect(redacted.callId).toBe(transcript.callId);
    expect(transcript.turns[0]?.text).toBe('Call me on 0541112222');
  });

  it('does not mask short digit runs', () => {
    expect(maskNumber('12345')).toBe('12345');
  });
});
