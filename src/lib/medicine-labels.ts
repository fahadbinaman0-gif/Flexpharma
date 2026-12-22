import { medicineDisplayName } from "@/lib/search";

/**
 * Short labels for compact medicine rows (POS, owner 2026-12-20).
 * The catalog bakes strength into brand names ("Amotid 500",
 * "Candifast 100") and carries long company / dosage-form names
 * ("Square Pharmaceuticals PLC, Pabna", "Paediatric Drops") that
 * truncate to "Square Pharmace…" / "Paedia…" in a phone row.
 * These helpers keep the recognisable part only; the full values
 * stay untouched in the data and on detail/edit screens.
 */

/**
 * Brand + the strength text still worth printing beside it.
 * `medicineDisplayName` already drops a strength the brand carries;
 * this splits its result so the row can style the strength smaller
 * and keep number+unit together (no orphan "mg" wrapping alone).
 * One extra case: a bare-number brand with a concentration
 * strength ("Amotid 125" + "125 mg/1.25 ml") keeps the unit and
 * qualifier ("mg/1.25 ml") so the concentration is not lost.
 */
export function splitMedicineDisplayName(
  brand: string | null,
  strength: string | null,
): { name: string; strength: string | null } {
  const name = (brand ?? "").trim().replace(/\s+/g, " ");
  const s = (strength ?? "").trim();
  const full = medicineDisplayName(brand, strength);
  if (!s || full === name) {
    const tail = name.match(/([\d.,]+)\s*$/);
    const head = s.match(/^([\d.,]+)\s*([a-zA-Z%]+)(\/.*)$/);
    if (tail && head && Number(tail[1].replace(/,/g, "")) === Number(head[1].replace(/,/g, ""))) {
      return { name, strength: `${head[2]}${head[3]}` };
    }
    return { name: full, strength: null };
  }
  if (full.startsWith(`${name} `)) {
    return { name, strength: full.slice(name.length + 1) };
  }
  return { name: full, strength: null };
}

const COMPANY_SUFFIXES = new Set([
  "pharmaceuticals",
  "pharmaceutical",
  "laboratories",
  "laboratory",
  "labs",
  "lab",
  "industries",
  "industry",
  "limited",
  "ltd",
  "plc",
  "pvt",
  "private",
  "inc",
  "company",
  "co",
  "corp",
  "corporation",
  "bangladesh",
  "bd",
]);

/**
 * Recognisable short company name: drop the location after a comma
 * and the corporate suffix words, keep the distinctive part
 * ("Square Pharmaceuticals PLC, Pabna" -> "Square",
 * "The ACME Laboratories Ltd." -> "ACME",
 * "Advanced Chemical Industries Limited" -> "Advanced Chemical").
 * Never returns empty — a name made only of suffix words is kept.
 */
export function shortCompanyName(
  company: string | null | undefined,
): string | null {
  const raw = (company ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const beforeComma = raw.split(",")[0].trim();
  const words = beforeComma.split(" ");
  while (
    words.length > 1 &&
    COMPANY_SUFFIXES.has(words[words.length - 1].toLowerCase().replace(/\.$/, ""))
  ) {
    words.pop();
  }
  if (words.length > 1 && words[0].toLowerCase() === "the") words.shift();
  const short = words.join(" ").trim();
  return short || raw;
}

/**
 * Short dosage-form label for the tiny tile under the icon:
 * "Paediatric Drops" -> "Drops", "Powder For Suspension" ->
 * "Powder", "Film Coated Tablet" -> "Tablet". Short forms
 * (Tablet, Capsule, Syrup, Cream) pass through unchanged.
 */
export function shortDosageFormLabel(
  dosageForm: string | null | undefined,
): string | null {
  const raw = (dosageForm ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes("powder")) return "Powder";
  if (lower.endsWith("drops")) {
    return lower.startsWith("eye")
      ? "Eye Drops"
      : lower.startsWith("ear")
        ? "Ear Drops"
        : lower.startsWith("nasal")
          ? "Nasal Drops"
          : "Drops";
  }
  if (lower.includes("suspension")) return "Suspension";
  if (lower.includes("solution")) return "Solution";
  if (lower.includes("injection")) return "Injection";
  if (lower.includes("tablet")) return "Tablet";
  if (lower.includes("capsule")) return "Capsule";
  if (lower.includes("suppositor")) return "Suppository";
  if (lower.includes("pessar")) return "Pessary";
  if (lower.includes("inhaler")) return "Inhaler";
  if (lower.includes("ointment")) return "Ointment";
  return raw;
}

/**
 * Short batch number for compact cart detail: long generated
 * numbers ("STK-20261206-418") keep only the recognisable tail
 * ("…418"); short real batch numbers ("645", "A123") pass through.
 * Full number stays in edit/detail screens.
 */
export function shortBatchNo(batchNo: string | null | undefined): string | null {
  const raw = (batchNo ?? "").trim();
  if (!raw) return null;
  if (raw.length <= 10) return raw;
  const tail = raw.split("-").filter(Boolean).pop() ?? raw;
  return tail.length < raw.length ? `…${tail}` : `…${raw.slice(-6)}`;
}
