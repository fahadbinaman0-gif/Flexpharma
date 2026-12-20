/**
 * Strip redundant leading zeros from a number input's raw text while
 * the user types (owner, 2026-12-19: POS discount pre-filled "0",
 * typing 50 showed "050").
 *
 * "050" -> "50", "00" -> "0", "00.5" -> "0.5", "-050" -> "-50".
 * Preserved as typed: "" (empty allowed), "0", "0." and "0.5"
 * (decimals), ".5", "-", and anything non-plain (exponents etc.).
 */
export function normalizeLeadingZeros(raw: string): string {
  const match = /^(-?)0+(\d.*)?$/.exec(raw);
  if (!match) return raw;
  const [, sign, rest] = match;
  if (rest === undefined) return `${sign}0`;
  if (rest.startsWith(".")) return `${sign}0${rest}`;
  return `${sign}${rest}`;
}
