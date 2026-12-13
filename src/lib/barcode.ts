/**
 * Barcode helpers (camera scanning, 2026-12-12).
 *
 * Medicine boxes carry EAN-13 / EAN-8 / UPC-A / UPC-E / Code 128
 * barcodes. The same box can be read two ways: a UPC-A code typed
 * or saved as 12 digits comes back from an EAN-13 scan with a
 * leading zero (and the other way round), so matching ignores
 * leading zeros on all-digit codes. Non-numeric codes (Code 128
 * with letters) compare case-insensitively with spaces and
 * hyphens removed — the way a person would type them.
 */

/** Trim and drop the spaces/hyphens people type between groups. */
export function normalizeBarcode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "");
}

/**
 * The comparison key for a barcode: all-digit codes lose their
 * leading zeros (UPC-A 012345678905 == EAN-13 0012345678905),
 * anything else is upper-cased. Empty stays empty.
 */
export function barcodeKey(raw: string | null | undefined): string {
  if (!raw) return "";
  const normalized = normalizeBarcode(raw);
  if (normalized === "") return "";
  if (/^\d+$/.test(normalized)) {
    return normalized.replace(/^0+/, "") || "0";
  }
  return normalized.toUpperCase();
}

/** True when two barcodes mean the same box. Empty never matches. */
export function barcodesMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const keyA = barcodeKey(a);
  return keyA !== "" && keyA === barcodeKey(b);
}

/**
 * A scanned value worth acting on: 6–30 characters of letters,
 * digits and the few symbols Code 128 allows. Filters out camera
 * misreads (empty strings, stray punctuation) before lookup.
 */
export function isPlausibleBarcode(raw: string): boolean {
  const normalized = normalizeBarcode(raw);
  return /^[A-Za-z0-9][A-Za-z0-9._/+]{5,29}$/.test(normalized);
}

/**
 * EAN-13 / EAN-8 / UPC-A check digit. Returns true/false for
 * those lengths, null when the code is some other shape (Code
 * 128 and friends carry their own internal check, already
 * verified by the decoder).
 */
export function eanCheckDigitValid(raw: string): boolean | null {
  const digits = normalizeBarcode(raw);
  if (!/^\d+$/.test(digits)) return null;
  if (![8, 12, 13].includes(digits.length)) return null;
  // Weight 3 on every second digit counting from the right,
  // excluding the check digit itself.
  let sum = 0;
  for (let i = digits.length - 2, weight = 3; i >= 0; i -= 1, weight = weight === 3 ? 1 : 3) {
    sum += Number(digits[i]) * weight;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits[digits.length - 1]);
}

/**
 * A typed search term that is really a barcode, not a medicine
 * name: all digits (6+, the way a scanner or a person typing the
 * box code sends it), or a Code 128 shape with digits and
 * capitals only. A name like "napa500" or "vitamin d3" is NOT a
 * barcode — Enter on those keeps the normal name-search meaning.
 * Used at the POS: Enter on an unmatched barcode opens the
 * link-this-barcode dialog instead of doing nothing.
 */
export function looksLikeBarcode(raw: string): boolean {
  const normalized = normalizeBarcode(raw);
  if (/^\d{6,30}$/.test(normalized)) return true;
  return (
    isPlausibleBarcode(normalized) &&
    /\d/.test(normalized) &&
    !/[a-z]/.test(normalized)
  );
}

/**
 * Accept a decoded value only when it is plausible and, for
 * EAN/UPC shapes, its check digit is right — a camera misread
 * that fails the check digit should keep scanning, not look up
 * the wrong medicine.
 */
export function acceptScannedBarcode(raw: string): string | null {
  const normalized = normalizeBarcode(raw);
  if (!isPlausibleBarcode(normalized)) return null;
  if (eanCheckDigitValid(normalized) === false) return null;
  return normalized;
}
