/**
 * Input sanitizers and validators separating strict text-only vs number-only fields.
 * Text-only supports English, Amharic (Ethiopic), and Afaan Oromoo letters without digits.
 */

export const TEXT_ONLY_NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u;

export function sanitizeTextOnlyInput(value: string, maxLength = 120): string {
  return value.replace(/[^\p{L}\p{M}\s.'’-]/gu, "").slice(0, maxLength);
}

export function sanitizeDigitsOnly(value: string, maxLength?: number): string {
  const digits = value.replace(/\D/g, "");
  return typeof maxLength === "number" ? digits.slice(0, maxLength) : digits;
}

export function sanitizeDecimalInput(value: string, maxLength = 14): string {
  const cleaned = value.replace(/[^0-9.-]/g, "");
  const negative = cleaned.startsWith("-") ? "-" : "";
  const unsigned = cleaned.replace(/-/g, "");
  const [whole = "", ...rest] = unsigned.split(".");
  const fraction = rest.length > 0 ? `.${rest.join("")}` : "";
  return `${negative}${whole}${fraction}`.slice(0, maxLength);
}

export function sanitizePositiveDecimalInput(value: string, maxLength = 12): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  const [whole = "", ...rest] = cleaned.split(".");
  const fraction = rest.length > 0 ? `.${rest.join("")}` : "";
  return `${whole}${fraction}`.slice(0, maxLength);
}

export function sanitizeSignedInteger(value: string, maxLength = 8): string {
  const cleaned = value.replace(/[^0-9-]/g, "");
  const negative = cleaned.startsWith("-") ? "-" : "";
  const digits = cleaned.replace(/-/g, "");
  return `${negative}${digits}`.slice(0, maxLength);
}
