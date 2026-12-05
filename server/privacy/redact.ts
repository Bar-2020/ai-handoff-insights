/** Keeps the last 3 digits of a phone number: 0521234567 -> *******567. */
export function maskNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 7) return value;
  return `${'*'.repeat(digits.length - 3)}${digits.slice(-3)}`;
}
