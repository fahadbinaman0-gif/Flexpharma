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
 * Dosage-form abbreviation printed before the medicine name on
 * invoices (owner, 2026-12-31): "Tab. Toti 1 mg", "Syp. Amotid …".
 * Compound forms keep their distinguishing qualifier ("MUPS Tab.",
 * "DR Cap.", "Eye Drops.", "IV Inj."); every prefix ends with a dot
 * for consistency, full words included ("Drops.", "Cream."). Filler
 * words that say
 * nothing to the customer ("Film Coated", "Soft Gelatin",
 * "Paediatric") are dropped. Unknown or empty forms return null —
 * the invoice then shows the name as-is; a form is never guessed
 * from the brand name.
 */
const FORM_ABBREVIATIONS: Record<string, string> = {
  tablet: "Tab.",
  tab: "Tab.",
  capsule: "Cap.",
  cap: "Cap.",
  caplet: "Caplet.",
  syrup: "Syp.",
  suspension: "Susp.",
  injection: "Inj.",
  cream: "Cream.",
  ointment: "Oint.",
  drops: "Drops.",
  drop: "Drops.",
  inhaler: "Inhaler.",
  suppository: "Supp.",
  suppositories: "Supp.",
  pessary: "Pessary.",
  pessaries: "Pessary.",
  powder: "Powder.",
  solution: "Soln.",
  gel: "Gel.",
  lotion: "Lotion.",
  spray: "Spray.",
  paste: "Paste.",
  elixir: "Elixir.",
  emulsion: "Emulsion.",
  granules: "Granules.",
  lozenge: "Lozenge.",
  patch: "Patch.",
  shampoo: "Shampoo.",
  soap: "Soap.",
  oil: "Oil.",
  liquid: "Liquid.",
  foam: "Foam.",
  mouthwash: "Mouthwash.",
  gargle: "Gargle.",
  balm: "Balm.",
  liniment: "Liniment.",
  paint: "Paint.",
  wash: "Wash.",
  serum: "Serum.",
  film: "Film.",
};

const FORM_FILLER_WORDS = new Set([
  "film",
  "coated",
  "soft",
  "hard",
  "gelatin",
  "paediatric",
  "pediatric",
  "skin",
  "for",
]);

const FORM_ACRONYMS = new Set([
  "mups",
  "dr",
  "xr",
  "sr",
  "er",
  "mr",
  "cr",
  "hfa",
  "iv",
  "im",
  "sc",
  "id",
  "mdi",
  "dpi",
]);

function formQualifier(words: string[]): string {
  return words
    .filter((word) => !FORM_FILLER_WORDS.has(word))
    .map((word) =>
      word
        .split("/")
        .map((part) =>
          FORM_ACRONYMS.has(part)
            ? part.toUpperCase()
            : part.charAt(0).toUpperCase() + part.slice(1),
        )
        .join("/"),
    )
    .join(" ");
}

export function dosageFormAbbreviation(
  dosageForm: string | null | undefined,
): string | null {
  const raw = (dosageForm ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const words = raw
    .toLowerCase()
    .replace(/[.,]/g, "")
    .split(" ")
    .filter(Boolean);

  // "Solution For Injection" / "Powder For Injection" is an
  // injection, not a solution or powder.
  const injectionAt = words.indexOf("injection");
  if (injectionAt >= 0) {
    const qualifier = formQualifier(
      words
        .slice(0, injectionAt)
        .filter((word) => !["solution", "powder", "suspension"].includes(word)),
    );
    return qualifier ? `${qualifier} Inj.` : "Inj.";
  }

  // "Powder/Granules For Suspension" is sold as the powder.
  if (words.includes("suspension")) {
    if (words.includes("powder")) return "Powder.";
    if (words.includes("granules")) return "Granules.";
  }

  // The form word is the last known word ("Film Coated Tablet").
  for (let i = words.length - 1; i >= 0; i--) {
    const abbreviation = FORM_ABBREVIATIONS[words[i]];
    if (!abbreviation) continue;
    let qualifierWords = words.slice(0, i);
    // "Oral Suspension" / "Oral Solution" need no qualifier; the
    // site matters for gel/paste, so it stays there.
    if (["suspension", "solution"].includes(words[i])) {
      qualifierWords = qualifierWords.filter((word) => word !== "oral");
    }
    if (words[i] === "inhaler") {
      qualifierWords = qualifierWords.filter(
        (word) => !["metered", "dose"].includes(word),
      );
    }
    const qualifier = formQualifier(qualifierWords);
    return qualifier ? `${qualifier} ${abbreviation}` : abbreviation;
  }
  return null;
}

/**
 * Invoice item name: form abbreviation + display name
 * ("Tab. Toti 1 mg"). No prefix when the form is unknown, and no
 * double prefix when the stored name already starts with the
 * abbreviation or the full form word ("Tab. Napa", "Tablet Napa").
 */
export function invoiceMedicineName(
  brand: string | null,
  strength: string | null,
  dosageForm: string | null | undefined,
): string {
  const name = medicineDisplayName(brand, strength);
  const abbreviation = dosageFormAbbreviation(dosageForm);
  if (!abbreviation || !name) return name;
  const firstWord = name.split(" ")[0].toLowerCase().replace(/\.$/, "");
  const abbreviationWords = abbreviation
    .toLowerCase()
    .replace(/\./g, "")
    .split(" ");
  if (
    abbreviationWords.includes(firstWord) ||
    FORM_ABBREVIATIONS[firstWord] === abbreviation.split(" ").pop()
  ) {
    return name;
  }
  return `${abbreviation} ${name}`;
}

/**
 * POS row form suffix (owner 2027-01-01): form abbreviation AFTER
 * the medicine name, as it was before ("Napa 500 mg Tab.",
 * "Seclo 20 mg Cap.") — the icon tile keeps its form label too.
 * Invoice keeps the prefix form; this is POS only. Null when the
 * form is unknown or the name already carries the form word /
 * abbreviation, so it never doubles.
 */
export function posMedicineFormSuffix(
  brand: string | null,
  strength: string | null,
  dosageForm: string | null | undefined,
): string | null {
  const name = medicineDisplayName(brand, strength);
  const abbreviation = dosageFormAbbreviation(dosageForm);
  if (!abbreviation || !name) return null;
  const nameWords = name
    .toLowerCase()
    .replace(/\./g, "")
    .split(" ")
    .filter(Boolean);
  const abbreviationWords = abbreviation
    .toLowerCase()
    .replace(/\./g, "")
    .split(" ");
  const lastAbbreviationWord = abbreviationWords[abbreviationWords.length - 1];
  if (
    nameWords.some(
      (word) =>
        abbreviationWords.includes(word) ||
        FORM_ABBREVIATIONS[word]?.toLowerCase().replace(/\./g, "") ===
          lastAbbreviationWord,
    )
  ) {
    return null;
  }
  return abbreviation;
}

export function posMedicineName(
  brand: string | null,
  strength: string | null,
  dosageForm: string | null | undefined,
): string {
  const name = medicineDisplayName(brand, strength);
  const suffix = posMedicineFormSuffix(brand, strength, dosageForm);
  return suffix ? `${name} ${suffix}` : name;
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
