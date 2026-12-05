import type { Transcript } from '../../shared/types/call.types.js';

/** Keeps the last 3 digits of a phone number: 0521234567 -> *******567. */
export function maskNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 7) return value;
  return `${'*'.repeat(digits.length - 3)}${digits.slice(-3)}`;
}

/** 7+ digits, optionally with spaces or dashes: phone numbers, ID numbers, card numbers. */
const NUMBER_PATTERN = /\+?\d[\d\s-]{5,}\d/g;
const EMAIL_PATTERN = /[\w.+-]+@[\w-]+\.[\w.-]+/g;

/** Masks every phone-like number inside free text, e.g. a CallerID of `"Dana" <0521234567>`. */
export function maskPhones(text: string): string {
  return text.replace(NUMBER_PATTERN, (match) => maskNumber(match));
}

/** An Asterisk channel name ends in an 8-digit hex sequence (`-0000002a`, or `-0000002a;1` for Local channels). */
const CHANNEL_SUFFIX = /-[0-9a-f]{8}(;\d+)?$/i;

/**
 * Masks phone numbers inside PBX fields such as `PJSIP/0521234567@trunk` or
 * `SIP/0521234567-00000a1b`, keeping the channel's sequence suffix readable.
 */
export function maskDialled(value: string): string {
  const suffix = value.match(CHANNEL_SUFFIX)?.[0] ?? '';
  return maskPhones(value.slice(0, value.length - suffix.length)) + suffix;
}

/**
 * Removes personal data that has a fixed shape before text leaves our system.
 * Names and addresses have no fixed shape and are not caught; see the README.
 */
export function redactText(text: string): string {
  return maskPhones(text.replace(EMAIL_PATTERN, '[email]'));
}

export function redactTranscript(transcript: Transcript): Transcript {
  return { ...transcript, turns: transcript.turns.map((turn) => ({ ...turn, text: redactText(turn.text) })) };
}
