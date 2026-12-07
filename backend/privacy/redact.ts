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
