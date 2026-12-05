/** Keeps the last 3 digits of a phone number: 0521234567 -> *******567. */
export function maskNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 7) return value;
  return `${'*'.repeat(digits.length - 3)}${digits.slice(-3)}`;
}

const PHONE_PATTERN = /\+?\d[\d\s-]{5,}\d/g;

/** Masks every phone-like number inside free text, e.g. a CallerID of `"Dana" <0521234567>`. */
export function maskPhones(text: string): string {
  return text.replace(PHONE_PATTERN, (match) => maskNumber(match));
}
